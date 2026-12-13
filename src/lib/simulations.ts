import "server-only";
import { eq } from "drizzle-orm";
import { db, simulations } from "@/db";
import { downloadPan2Video, getPan2Job } from "@/lib/pan2";
import { saveFile } from "@/lib/storage";

export type Simulation = typeof simulations.$inferSelect;

export function toClient(s: Simulation) {
  return {
    id: s.id,
    whatIf: s.whatIf,
    imageUrl: s.imageUrl,
    videoUrl: s.videoUrl,
    lastFrameUrl: s.lastFrameUrl,
    parentId: s.parentId,
    caption: s.caption,
    seconds: s.seconds,
    mode: s.mode,
    status: s.status,
    error: s.error,
    createdAt: s.createdAt.toISOString(),
  };
}
export type ClientSimulation = ReturnType<typeof toClient>;

/** Brings a PAN 2 job's status up to date with the worker; downloads and stores the video when done. */
export async function refreshSimulation(s: Simulation): Promise<Simulation> {
  if (s.mode !== "pan2" || !s.jobId || (s.status !== "queued" && s.status !== "rendering")) return s;
  try {
    const job = await getPan2Job(s.jobId);
    if (job.status === "done") {
      const result = await downloadPan2Video(s.jobId);
      const videoUrl = await saveFile(result.video, "video/mp4", "sim");
      const lastFrameUrl = result.lastFrame ? await saveFile(result.lastFrame, "image/png", "frame").catch(() => null) : null;
      // Keep the caption the model really used (FastPAN2's rewriter writes it when Claude didn't).
      const caption = result.caption && isJson(result.caption) ? result.caption : s.caption;
      const [u] = await db
        .update(simulations)
        .set({ status: "done", videoUrl, lastFrameUrl, caption, finishedAt: new Date() })
        .where(eq(simulations.id, s.id))
        .returning();
      return u;
    }
    if (job.status !== s.status) {
      const done = job.status === "failed" || job.status === "blocked";
      const [u] = await db
        .update(simulations)
        .set({ status: job.status, error: job.error ?? null, finishedAt: done ? new Date() : null })
        .where(eq(simulations.id, s.id))
        .returning();
      return u;
    }
  } catch (err) {
    console.error("refreshSimulation", err);
    // Transient worker/network error: keep the current status and try again on the next poll.
  }
  return s;
}

function isJson(text: string) {
  try {
    return typeof JSON.parse(text) === "object";
  } catch {
    return false;
  }
}
