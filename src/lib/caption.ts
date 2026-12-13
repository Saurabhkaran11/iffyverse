import "server-only";
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AI_MODEL, aiEnabled, anthropic } from "@/lib/ai";

/**
 * PAN 2 / FastPAN2 are conditioned on a structured caption: one line of JSON with exactly seven keys,
 * in this order (Reactor FastPAN2 prompt guide, "Writing a raw caption"):
 *   video_style, lighting, perspective_view, subjects_lifecycle, init_frame_visual_description, events, quality
 *
 * Claude fills a simpler draft (numbers instead of time strings, subject numbers instead of ids); the
 * code then builds the exact caption, so key order, time ranges with no gaps, subject ids and camera
 * tags are always valid whatever the model returns.
 */

export const CAMERA_TAGS = [
  "static",
  "pan_left",
  "pan_right",
  "tilt_up",
  "tilt_down",
  "track_left",
  "track_right",
  "dolly_forward",
  "dolly_backward",
  "dolly_up",
  "dolly_down",
  "zoom_in",
  "zoom_out",
  "roll_clockwise",
  "roll_counterclockwise",
  "unstable",
] as const;
type CameraTag = (typeof CAMERA_TAGS)[number];

const DraftSchema = z.object({
  video_style: z.string().describe("The look or medium in one sentence; say it is one continuous shot"),
  lighting: z.string(),
  perspective_view: z.string().describe("Viewpoint and framing, matching the image"),
  subjects: z
    .array(z.object({ display_name: z.string(), subject_attribute: z.string().describe("Stable appearance") }))
    .describe("Main actors or moving objects. Subject 1 is the first entry"),
  init_frame_visual_description: z.string().describe("The first frame as a still, from the image. No future action"),
  events: z.array(
    z.object({
      start_sec: z.number(),
      end_sec: z.number(),
      event_description: z.string().describe("What happens, referring to subjects in plain words"),
      camera: z.array(z.object({ start_sec: z.number(), end_sec: z.number(), tags: z.array(z.enum(CAMERA_TAGS)) })),
      actions: z.array(
        z.object({
          start_sec: z.number(),
          end_sec: z.number(),
          subject: z.number().int().describe("1-based subject number performing the action"),
          action: z.string().describe("The action, without the subject's name at the start"),
        }),
      ),
    }),
  ),
  video_quality: z.string(),
});
type Draft = z.infer<typeof DraftSchema>;

export type Pan2Caption = {
  video_style: string;
  lighting: string;
  perspective_view: string;
  subjects_lifecycle: { subject_id: string; display_name: string; subject_attribute: string }[];
  init_frame_visual_description: string;
  events: {
    event_index: number;
    time_range_sec: string;
    event_description: string;
    camera_motion: { time_range_sec: string; camera_motion: CameraTag[] }[];
    contained_actions: { time_range_sec: string; action: string }[];
  }[];
  quality: { video_quality: string; text_logos_overlays: null; artifacts: null };
};

const SYSTEM = `You plan videos for PAN 2, a world model that turns a starting image plus a "what if" into one continuous, physically plausible shot.
Fill in the caption draft for the user's request.
- The attached image is the exact first frame. Describe what is actually in it in init_frame_visual_description and perspective_view; don't invent a different scene. Use events for what happens next.
- Keep the user's intent; add only the concrete physical detail needed to simulate it (forces, materials, motion, consequences).
- One continuous shot: no cuts, no scene changes, no jumps in time.
- Match the amount of action to the duration: one or two beats for 5 seconds, a sequence for 20.
- Events are chronological, start at 0 and end exactly at the requested duration with no gaps. Two to five events.
- Camera: "static" unless movement helps; never combine "static" with a movement tag.
- Describe motion at a natural pace. Avoid "fast", "rapid", "quick". No sound or dialogue (video only). Never mention frame numbers.
- Be concise: the whole caption must stay well under 1,200 words.`;

const r2 = (n: number) => Math.round(n * 100) / 100;
const range = (a: number, b: number) => `${r2(a)} to ${r2(b)}`;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));

/** Turns spans into contiguous ranges covering [lo, hi] (sorted, gaps closed, overlaps removed). */
function cover<T extends { start_sec: number; end_sec: number }>(items: T[], lo: number, hi: number): (T & { a: number; b: number })[] {
  const sorted = [...items].sort((x, y) => x.start_sec - y.start_sec);
  const out: (T & { a: number; b: number })[] = [];
  let cursor = lo;
  sorted.forEach((it, i) => {
    const last = i === sorted.length - 1;
    const b = last ? hi : clamp(it.end_sec, cursor, hi);
    if (b <= cursor && !last) return;
    out.push({ ...it, a: cursor, b: Math.max(b, cursor) });
    cursor = b;
  });
  return out;
}

function cleanTags(tags: CameraTag[]): CameraTag[] {
  const unique = [...new Set(tags)];
  const moving = unique.filter((t) => t !== "static");
  return moving.length ? moving : ["static"];
}

/** Builds PAN 2's exact caption (key order, ids, time strings) from a draft. */
export function toPan2Caption(d: Draft, seconds: number): Pan2Caption {
  const subjects = d.subjects.slice(0, 8);
  const events = cover(d.events.length ? d.events : [{ start_sec: 0, end_sec: seconds, event_description: "The scene unfolds.", camera: [], actions: [] }], 0, seconds);
  return {
    video_style: d.video_style,
    lighting: d.lighting,
    perspective_view: d.perspective_view,
    subjects_lifecycle: subjects.map((s, i) => ({
      subject_id: `<|Subject${i + 1}|>`,
      display_name: s.display_name,
      subject_attribute: s.subject_attribute,
    })),
    init_frame_visual_description: d.init_frame_visual_description,
    events: events.map((e, i) => {
      const cams = e.camera.length ? cover(e.camera, e.a, e.b) : [{ a: e.a, b: e.b, tags: ["static"] as CameraTag[] }];
      const actions = e.actions
        .filter((x) => x.subject >= 1 && x.subject <= subjects.length)
        .map((x) => {
          const a = clamp(x.start_sec, e.a, e.b);
          const b = clamp(x.end_sec, a, e.b);
          return { time_range_sec: range(a, b > a ? b : e.b), action: `<|Subject${x.subject}|> ${x.action.trim()}` };
        });
      return {
        event_index: i,
        time_range_sec: range(e.a, e.b),
        event_description: e.event_description,
        camera_motion: cams.map((c) => ({ time_range_sec: range(c.a, c.b), camera_motion: cleanTags(c.tags) })),
        contained_actions: actions,
      };
    }),
    quality: { video_quality: d.video_quality, text_logos_overlays: null, artifacts: null },
  };
}

/** Rough guard for FastPAN2's 1536-token prompt limit (JSON averages ~3.5 chars per token). */
export function captionFits(captionJson: string) {
  return captionJson.length <= 5000;
}

/**
 * Asks Claude for a PAN 2 caption. Returns null when Claude isn't configured, so the caller can let
 * Reactor's built-in rewriter write it (prompt_mode "rewrite"), or use a template for other backends.
 */
export async function buildCaption(input: {
  whatIf: string;
  seconds: number;
  image: Buffer;
  imageType: "image/png" | "image/jpeg" | "image/webp";
}): Promise<{ caption: Pan2Caption | null; refused?: boolean }> {
  if (!aiEnabled()) return { caption: null };

  const res = await anthropic().beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(DraftSchema) },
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
  if (res.stop_reason === "refusal") return { caption: null, refused: true };
  if (!res.parsed_output) throw new Error("Couldn't build the simulation prompt. Please try again.");
  return { caption: toPan2Caption(res.parsed_output, input.seconds) };
}

/** Template caption for the self-hosted worker or demo mode when Claude isn't configured. */
export function fallbackCaption(whatIf: string, seconds: number): Pan2Caption {
  const mid = Math.round(seconds / 2);
  return toPan2Caption(
    {
      video_style: "Photorealistic footage in one uninterrupted continuous shot.",
      lighting: "Consistent with the starting image.",
      perspective_view: "The same viewpoint and framing as the starting image.",
      subjects: [],
      init_frame_visual_description: "Exactly the starting image.",
      events: [
        { start_sec: 0, end_sec: mid, event_description: `The situation begins to change: ${whatIf}`, camera: [], actions: [] },
        { start_sec: mid, end_sec: seconds, event_description: "The consequences play out and the scene comes to rest.", camera: [], actions: [] },
      ],
      video_quality: "High realism, sharp natural detail, temporally consistent.",
    },
    seconds,
  );
}
