import { and, count, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { db, simulations, universes } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { buildCaption, captionFits, fallbackCaption } from "@/lib/caption";
import { pan2Backend, submitPan2Job } from "@/lib/pan2";
import { readStoredFile, saveFile } from "@/lib/storage";
import { toClient } from "@/lib/simulations";

export const maxDuration = 120;

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
const MAX_IMAGE = 4 * 1024 * 1024; // fits under serverless request limits

const fieldsSchema = z.object({
  universeId: z.string().uuid(),
  whatIf: z.string().trim().min(3, "Describe your what-if").max(500, "Keep the what-if under 500 characters"),
  seconds: z.coerce.number().int().min(5).max(20),
});

function fail(error: string, status = 400) {
  return Response.json({ error }, { status });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return fail("Please log in again.", 401);

  const form = await req.formData().catch(() => null);
  if (!form) return fail("Invalid form data.");
  const parsed = fieldsSchema.safeParse({
    universeId: form.get("universeId"),
    whatIf: form.get("whatIf"),
    seconds: form.get("seconds") ?? 10,
  });
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { universeId, whatIf, seconds } = parsed.data;

  // "What next?": continue from the last frame of one of the user's own finished simulations.
  const parentField = form.get("parentId");
  const parentId = typeof parentField === "string" && parentField ? parentField : null;
  if (parentId && !z.string().uuid().safeParse(parentId).success) return fail("Invalid simulation to continue.");

  const file = form.get("image");
  if (!parentId) {
    if (!(file instanceof File) || file.size === 0) return fail("Choose a starting image.");
    if (!IMAGE_TYPES.includes(file.type as (typeof IMAGE_TYPES)[number])) return fail("Use a PNG, JPEG or WebP image.");
    if (file.size > MAX_IMAGE) return fail("Image is too large (max 4 MB).");
  }

  const [universe] = await db
    .select({ id: universes.id })
    .from(universes)
    .where(and(eq(universes.id, universeId), eq(universes.ownerId, user.id)));
  if (!universe) return fail("Universe not found.", 404);

  const limit = Number(process.env.SIM_HOURLY_LIMIT ?? 10);
  const [{ used }] = await db
    .select({ used: count() })
    .from(simulations)
    .where(and(eq(simulations.ownerId, user.id), gt(simulations.createdAt, new Date(Date.now() - 3600_000))));
  if (used >= limit) return fail(`You've reached the limit of ${limit} simulations per hour.`, 429);

  let image: Buffer;
  let imageType: (typeof IMAGE_TYPES)[number];
  let parentFrameUrl: string | null = null;
  if (parentId) {
    // Ownership is checked here on the server; the client only names the simulation.
    const [parent] = await db
      .select({ lastFrameUrl: simulations.lastFrameUrl, universeId: simulations.universeId })
      .from(simulations)
      .where(and(eq(simulations.id, parentId), eq(simulations.ownerId, user.id), eq(simulations.status, "done")));
    if (!parent || parent.universeId !== universeId || !parent.lastFrameUrl) return fail("That simulation can't be continued.", 404);
    try {
      image = (await readStoredFile(parent.lastFrameUrl)).data;
    } catch {
      return fail("Couldn't load the last frame. Try again.", 502);
    }
    imageType = "image/png";
    parentFrameUrl = parent.lastFrameUrl;
  } else {
    const f = file as File;
    image = Buffer.from(await f.arrayBuffer());
    imageType = f.type as (typeof IMAGE_TYPES)[number];
  }

  const backend = pan2Backend();
  let caption;
  try {
    const result = await buildCaption({ whatIf, seconds, image, imageType });
    if (result.refused) return fail("This what-if can't be simulated. Try a different idea.", 422);
    caption = result.caption;
  } catch (err) {
    console.error("buildCaption", err);
    return fail("Couldn't prepare the simulation. Please try again.", 502);
  }

  // With Claude: send our structured caption as-is ("raw"). Without Claude (or if it's too long) on
  // Reactor: send the plain what-if and let FastPAN2's rewriter, which also sees the image, write it.
  let captionJson = caption ? JSON.stringify(caption) : "";
  let prompt = captionJson;
  let promptMode: "raw" | "rewrite" = "raw";
  if (backend === "reactor" && (!caption || !captionFits(captionJson))) {
    prompt = `What happens next: ${whatIf}. One continuous shot from the opening frame; the camera stays where it is unless the action needs it to move.`;
    promptMode = "rewrite";
    captionJson = "";
  } else if (!caption) {
    captionJson = JSON.stringify(fallbackCaption(whatIf, seconds));
    prompt = captionJson;
  }
  const imageUrl = parentFrameUrl ?? (await saveFile(image, imageType, "img"));
  const seed = Math.floor(Math.random() * 2 ** 31);

  if (!backend) {
    const [row] = await db
      .insert(simulations)
      .values({ universeId, ownerId: user.id, whatIf, imageUrl, lastFrameUrl: imageUrl, parentId, caption: captionJson, seconds, seed, mode: "demo", status: "done", finishedAt: new Date() })
      .returning();
    return Response.json(toClient(row), { status: 201 });
  }

  let jobId: string;
  try {
    jobId = await submitPan2Job({ prompt, promptMode, image, imageType, seconds, seed });
  } catch (err) {
    console.error("submitPan2Job", err);
    const detail = err instanceof Error ? err.message : "";
    return fail(`The PAN 2 simulator couldn't start this job. ${detail}`.trim(), 503);
  }
  const [row] = await db
    .insert(simulations)
    .values({ universeId, ownerId: user.id, whatIf, imageUrl, parentId, caption: captionJson, seconds, seed, mode: "pan2", status: "queued", jobId })
    .returning();
  return Response.json(toClient(row), { status: 201 });
}
