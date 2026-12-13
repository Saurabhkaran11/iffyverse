import { and, count, desc, eq, gt } from "drizzle-orm";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { creations, db, universes } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { AI_MODEL, CREATION_KINDS, SYSTEM_PROMPT, aiEnabled, anthropic } from "@/lib/ai";

export const maxDuration = 300;

const bodySchema = z.object({
  universeId: z.string().uuid(),
  kind: z.enum(Object.keys(CREATION_KINDS) as [keyof typeof CREATION_KINDS, ...(keyof typeof CREATION_KINDS)[]]),
  prompt: z.string().trim().min(1).max(2000),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Please log in again." }, { status: 401 });
  if (!aiEnabled()) {
    return Response.json(
      { error: "AI Studio isn't configured yet. The site owner needs to set ANTHROPIC_API_KEY." },
      { status: 503 },
    );
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Describe what you want to create." }, { status: 400 });
  const { universeId, kind, prompt } = parsed.data;

  const [universe] = await db
    .select()
    .from(universes)
    .where(and(eq(universes.id, universeId), eq(universes.ownerId, user.id)));
  if (!universe) return Response.json({ error: "Universe not found." }, { status: 404 });

  // Per-user cap to keep API costs predictable (override with AI_HOURLY_LIMIT).
  const hourlyLimit = Number(process.env.AI_HOURLY_LIMIT ?? 20);
  const [{ used }] = await db
    .select({ used: count() })
    .from(creations)
    .innerJoin(universes, eq(universes.id, creations.universeId))
    .where(and(eq(universes.ownerId, user.id), gt(creations.createdAt, new Date(Date.now() - 3600_000))));
  if (used >= hourlyLimit) {
    return Response.json(
      { error: `You've reached the limit of ${hourlyLimit} creations per hour. Please try again later.` },
      { status: 429 },
    );
  }

  const recent = await db
    .select({ kind: creations.kind, content: creations.content })
    .from(creations)
    .where(eq(creations.universeId, universeId))
    .orderBy(desc(creations.createdAt))
    .limit(6);

  const canon = recent
    .reverse()
    .map((c, i) => `<entry index="${i + 1}" kind="${c.kind}">\n${c.content.slice(0, 3000)}\n</entry>`)
    .join("\n");

  const userMessage = `<universe name="${universe.name.replace(/"/g, "'")}">
${universe.description || "(no description yet: invent freely)"}
</universe>
${canon ? `<existing_entries>\n${canon}\n</existing_entries>\n` : ""}
Write ${CREATION_KINDS[kind]}.
Request: ${prompt}`;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let text = "";
      try {
        const ai = anthropic().beta.messages.stream({
          model: AI_MODEL,
          max_tokens: 16000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: "low" },
          system: SYSTEM_PROMPT,
          messages: [{ role: "user", content: userMessage }],
        });
        for await (const event of ai) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            text += event.delta.text;
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        const final = await ai.finalMessage();
        if (final.stop_reason === "refusal") {
          controller.enqueue(encoder.encode("\n\n[[ERROR]]The AI declined this request. Try rephrasing it."));
        } else if (text.trim()) {
          await db.insert(creations).values({ universeId, kind, prompt, content: text.trim() });
        }
      } catch (err) {
        const msg =
          err instanceof Anthropic.RateLimitError
            ? "The AI is busy right now. Please try again in a minute."
            : err instanceof Anthropic.AuthenticationError
              ? "AI Studio's API key is invalid. The site owner needs to update it."
              : "Something went wrong while generating. Please try again.";
        console.error("studio generate failed", err);
        controller.enqueue(encoder.encode(`\n\n[[ERROR]]${msg}`));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
