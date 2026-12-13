import "server-only";
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AI_MODEL, aiEnabled, anthropic } from "@/lib/ai";

/**
 * PAN 2 is conditioned on structured JSON captions (the format its prompt rewriter produces), not free text.
 * We use Claude, looking at the starting image, to turn a user's "what if" into that caption.
 */
export const CaptionSchema = z.object({
  video_style: z.string(),
  lighting: z.string(),
  perspective_view: z.string(),
  subjects: z.array(
    z.object({
      subject_id: z.string(),
      display_name: z.string(),
      subject_attribute: z.string(),
      init_frame_visual_description: z.string(),
    }),
  ),
  events: z.array(
    z.object({
      event_index: z.number().int(),
      time_range_sec: z.array(z.number()),
      event_description: z.string(),
      camera_motion: z.string(),
      contained_actions: z.array(z.object({ time_range_sec: z.array(z.number()), action: z.string() })),
    }),
  ),
  quality: z.string(),
});
export type Pan2Caption = z.infer<typeof CaptionSchema>;

const SYSTEM = `You write prompts for PAN 2, a world model that turns a starting image plus a "what if" into a physically plausible video.
Rewrite the user's request into PAN 2's structured caption.
Rules:
- The attached image is the exact first visible frame. Describe what is actually in it in init_frame_visual_description and perspective_view; don't invent a different scene.
- Preserve the user's intent; add only the concrete physical detail needed to simulate it (forces, materials, motion, consequences).
- Events must be in chronological order, cover 0 to the requested duration in seconds without gaps, and each time_range_sec is [start, end].
- Describe motion physically and at a natural pace. Avoid the words "fast", "rapid" and "quick". Never refer to frame numbers.
- display_name is a natural name (e.g. "the red kite"), never an id like "subject_1"; subject_id may be a short slug.
- camera_motion: say "static" unless camera movement helps tell the story.
- quality: one line describing high realism and temporal consistency.`;

export async function buildCaption(input: {
  whatIf: string;
  seconds: number;
  image: Buffer;
  imageType: "image/png" | "image/jpeg" | "image/webp";
}): Promise<{ caption: Pan2Caption; refused?: boolean }> {
  if (!aiEnabled()) return { caption: fallbackCaption(input.whatIf, input.seconds) };

  const res = await anthropic().beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(CaptionSchema) },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: input.imageType, data: input.image.toString("base64") } },
          { type: "text", text: `Duration: ${input.seconds} seconds.\nWhat if: ${input.whatIf}` },
        ],
      },
    ],
  });
  if (res.stop_reason === "refusal") return { caption: fallbackCaption(input.whatIf, input.seconds), refused: true };
  if (!res.parsed_output) throw new Error("Couldn't build the simulation prompt. Please try again.");
  return { caption: res.parsed_output };
}

/** Used without an Anthropic key: a minimal caption PAN 2 can still consume. */
export function fallbackCaption(whatIf: string, seconds: number): Pan2Caption {
  const mid = Math.round(seconds / 2);
  return {
    video_style: "photorealistic, natural colors",
    lighting: "consistent with the starting image",
    perspective_view: "same viewpoint as the starting image",
    subjects: [
      {
        subject_id: "scene",
        display_name: "the scene",
        subject_attribute: "as shown in the starting image",
        init_frame_visual_description: "exactly the starting image",
      },
    ],
    events: [
      {
        event_index: 0,
        time_range_sec: [0, mid],
        event_description: `The situation begins to change: ${whatIf}`,
        camera_motion: "static",
        contained_actions: [{ time_range_sec: [0, mid], action: whatIf }],
      },
      {
        event_index: 1,
        time_range_sec: [mid, seconds],
        event_description: "The consequences play out and the scene settles.",
        camera_motion: "static",
        contained_actions: [{ time_range_sec: [mid, seconds], action: "the scene reacts physically and comes to rest" }],
      },
    ],
    quality: "high realism, temporally consistent, no flicker",
  };
}
