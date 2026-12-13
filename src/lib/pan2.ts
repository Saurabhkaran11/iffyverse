import "server-only";

/**
 * PAN 2 / FastPAN2 video generation. Two backends:
 *
 * 1. Reactor (hosted, IFM's model-serving partner) — set REACTOR_API_KEY (model defaults to reactor/fast-pan2).
 *    Generations API, per docs.reactor.inc/preview/fast-pan2-8q4x2m: POST /files + PUT (start image),
 *    POST /generations {model, input: {prompt, seconds, seed, starting_frame, prompt_mode}}, poll, download.
 * 2. Self-hosted worker (see /pan-worker) — set PAN2_API_URL (+ PAN2_API_TOKEN).
 *
 * With neither set, the simulator runs in demo mode (no video).
 */

export type Pan2JobStatus = "queued" | "rendering" | "done" | "failed" | "blocked";
type Backend = "reactor" | "worker";

export function pan2Backend(): Backend | null {
  if (process.env.REACTOR_API_KEY) return "reactor";
  if (process.env.PAN2_API_URL) return "worker";
  return null;
}

export function pan2Enabled() {
  return pan2Backend() !== null;
}

export type Pan2Input = {
  /** A PAN 2 structured caption (promptMode "raw") or a plain description ("rewrite"). */
  prompt: string;
  promptMode: "raw" | "rewrite";
  image: Buffer;
  imageType: string;
  seconds: number;
  seed: number;
};

export type Pan2Result = { video: ArrayBuffer; lastFrame?: ArrayBuffer; caption?: string; rewriteStatus?: string };

/** Job ids are stored with a backend prefix so in-flight jobs keep working if the config changes. */
export async function submitPan2Job(input: Pan2Input): Promise<string> {
  return pan2Backend() === "reactor" ? `reactor:${await reactorSubmit(input)}` : `worker:${await workerSubmit(input)}`;
}

function split(jobId: string): [Backend, string] {
  const i = jobId.indexOf(":");
  if (i < 0) return ["worker", jobId]; // ids saved before prefixes existed
  return [jobId.slice(0, i) as Backend, jobId.slice(i + 1)];
}

export async function getPan2Job(jobId: string): Promise<{ status: Pan2JobStatus; error?: string }> {
  const [backend, id] = split(jobId);
  return backend === "reactor" ? reactorStatus(id) : workerStatus(id);
}

export async function downloadPan2Video(jobId: string): Promise<Pan2Result> {
  const [backend, id] = split(jobId);
  return backend === "reactor" ? reactorDownload(id) : { video: await workerDownload(id) };
}

/** fetch() that turns network failures ("fetch failed") into a message naming the service. */
async function call(service: string, url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    const reason = err instanceof Error && err.name === "TimeoutError" ? "timed out" : "is unreachable";
    throw new Error(`${service} ${reason} (${new URL(url).origin}).`);
  }
}

/* ------------------------------------------------------------------ Reactor */

function reactorBase() {
  return (process.env.REACTOR_API_URL ?? "https://api.reactor.inc").replace(/\/$/, "");
}

function reactorHeaders(json = true): Record<string, string> {
  const h: Record<string, string> = { Authorization: `Bearer ${process.env.REACTOR_API_KEY}` };
  if (json) h["Content-Type"] = "application/json";
  if (process.env.REACTOR_API_VERSION) h["Reactor-API-Version"] = process.env.REACTOR_API_VERSION;
  return h;
}

async function reactorError(res: Response, what: string) {
  const body = await res.text().catch(() => "");
  let msg = body.slice(0, 300);
  try {
    const j = JSON.parse(body);
    msg = j?.error?.message ?? j?.message ?? msg;
  } catch {}
  return new Error(`Reactor ${what} failed (${res.status}): ${msg}`);
}

async function reactorUpload(image: Buffer, mime: string): Promise<string> {
  const ext = mime.split("/")[1] ?? "png";
  const res = await call("Reactor", `${reactorBase()}/files`, {
    method: "POST",
    headers: reactorHeaders(),
    body: JSON.stringify({ name: `start.${ext === "jpeg" ? "jpg" : ext}`, size: image.length, mime_type: mime }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw await reactorError(res, "file upload");
  const { file_id, presigned_url } = (await res.json()) as { file_id: string; presigned_url: string };
  const put = await call("Reactor file storage", presigned_url, {
    method: "PUT",
    headers: { "Content-Type": mime },
    body: new Uint8Array(image),
    signal: AbortSignal.timeout(60_000),
  });
  if (!put.ok) throw new Error(`Reactor file upload failed (${put.status})`);
  return file_id;
}

export function reactorModel() {
  return process.env.REACTOR_MODEL || "reactor/fast-pan2";
}

/** The FastPAN2 `input` object (see the model's API reference on docs.reactor.inc). */
export function reactorInput(fileId: string, input: Pan2Input): Record<string, unknown> {
  return {
    prompt: input.prompt,
    prompt_mode: input.promptMode,
    starting_frame: fileId,
    seconds: input.seconds,
    seed: input.seed,
  };
}

async function reactorSubmit(input: Pan2Input): Promise<string> {
  const model = reactorModel();
  const fileId = await reactorUpload(input.image, input.imageType);
  const res = await call("Reactor", `${reactorBase()}/generations`, {
    method: "POST",
    headers: reactorHeaders(),
    body: JSON.stringify({ model, input: reactorInput(fileId, input) }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw await reactorError(res, "generation");
  const { id } = (await res.json()) as { id: string };
  return id;
}

type ReactorGeneration = {
  status: "queued" | "running" | "succeeded" | "failed";
  error?: { code?: string; message?: string } | null;
  files?: { name: string; content_type: string; url: string }[] | null;
};

async function reactorGet(id: string): Promise<ReactorGeneration> {
  const res = await call("Reactor", `${reactorBase()}/generations/${encodeURIComponent(id)}`, {
    headers: reactorHeaders(false),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw await reactorError(res, "status check");
  return (await res.json()) as ReactorGeneration;
}

async function reactorStatus(id: string): Promise<{ status: Pan2JobStatus; error?: string }> {
  const g = await reactorGet(id);
  switch (g.status) {
    case "queued":
      return { status: "queued" };
    case "running":
      return { status: "rendering" };
    case "succeeded":
      return { status: "done" };
    default: {
      const code = g.error?.code;
      if (code === "moderated") return { status: "blocked", error: "Reactor's safety filter blocked this simulation." };
      if (code === "credits_exhausted") return { status: "failed", error: "The Reactor account is out of credits." };
      if (code === "timed_out") return { status: "failed", error: "Reactor timed out generating this clip. Try again." };
      return { status: "failed", error: g.error?.message ?? `Generation failed${code ? ` (${code})` : ""}.` };
    }
  }
}

async function reactorDownload(id: string): Promise<Pan2Result> {
  const g = await reactorGet(id); // fresh signed URLs
  const files = g.files ?? [];
  const file = files.find((f) => f.name === "output.mp4") ?? files.find((f) => f.content_type === "video/mp4");
  if (!file) throw new Error("Reactor returned no video file");
  const res = await call("Reactor file storage", file.url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`Could not download the video (${res.status})`);
  const video = await res.arrayBuffer();

  // result.json has the caption the clip was actually generated from (FastPAN2 rewrites plain prompts).
  let caption: string | undefined;
  let rewriteStatus: string | undefined;
  const meta = files.find((f) => f.name === "result.json");
  if (meta) {
    try {
      const r = await call("Reactor file storage", meta.url, { signal: AbortSignal.timeout(30_000) });
      const json = (await r.json()) as { messages?: { type: string; data?: { clip?: { caption?: string; rewrite_status?: string } } }[] };
      const clip = json.messages?.find((m) => m.type === "clip_generated")?.data?.clip;
      caption = clip?.caption;
      rewriteStatus = clip?.rewrite_status;
    } catch (err) {
      console.error("reactor result.json", err); // not fatal: the video is what matters
    }
  }
  // last_frame.png lets the next simulation continue the scene ("What next?").
  let lastFrame: ArrayBuffer | undefined;
  const frameFile = files.find((f) => f.name === "last_frame.png");
  if (frameFile) {
    try {
      const r = await call("Reactor file storage", frameFile.url, { signal: AbortSignal.timeout(30_000) });
      if (r.ok) lastFrame = await r.arrayBuffer();
    } catch (err) {
      console.error("reactor last_frame.png", err); // not fatal
    }
  }
  return { video, lastFrame, caption, rewriteStatus };
}

/* ------------------------------------------------------- self-hosted worker */

function workerBase() {
  return process.env.PAN2_API_URL!.replace(/\/$/, "");
}

function workerHeaders(extra: Record<string, string> = {}) {
  const h: Record<string, string> = { ...extra };
  if (process.env.PAN2_API_TOKEN) h.Authorization = `Bearer ${process.env.PAN2_API_TOKEN}`;
  return h;
}

async function workerSubmit(input: Pan2Input): Promise<string> {
  const res = await call("The PAN 2 worker", `${workerBase()}/v1/jobs`, {
    method: "POST",
    headers: workerHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      prompt: input.prompt,
      image_base64: input.image.toString("base64"),
      image_mime: input.imageType,
      duration_sec: input.seconds,
      seed: input.seed,
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`PAN 2 worker rejected the job (${res.status}): ${(await res.text()).slice(0, 300)}`);
  return ((await res.json()) as { id: string }).id;
}

async function workerStatus(id: string): Promise<{ status: Pan2JobStatus; error?: string }> {
  const res = await call("The PAN 2 worker", `${workerBase()}/v1/jobs/${encodeURIComponent(id)}`, {
    headers: workerHeaders(),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 404) return { status: "failed", error: "The PAN 2 worker lost this job (was it restarted?)." };
  if (!res.ok) throw new Error(`PAN 2 worker status check failed (${res.status})`);
  return (await res.json()) as { status: Pan2JobStatus; error?: string };
}

async function workerDownload(id: string): Promise<ArrayBuffer> {
  const res = await call("The PAN 2 worker", `${workerBase()}/v1/jobs/${encodeURIComponent(id)}/video`, {
    headers: workerHeaders(),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`Could not download the video (${res.status})`);
  return res.arrayBuffer();
}
