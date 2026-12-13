import "server-only";

/**
 * PAN 2 / FastPAN2 video generation. Two backends:
 *
 * 1. Reactor (hosted, IFM's model-serving partner) — set REACTOR_API_KEY and REACTOR_MODEL.
 *    Uses Reactor's clip-generation API: POST /files (upload start image) -> POST /generations -> poll.
 *    Field names inside `input` are configurable because they depend on the model's schema on Reactor.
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

export type Pan2Input = { caption: string; image: Buffer; imageType: string; seconds: number; seed: number };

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

export async function downloadPan2Video(jobId: string): Promise<ArrayBuffer> {
  const [backend, id] = split(jobId);
  return backend === "reactor" ? reactorDownload(id) : workerDownload(id);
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

/** Builds the model `input`. Field names come from env so they can match the model's schema on Reactor. */
export function reactorInput(fileId: string, input: Pan2Input): Record<string, unknown> {
  const env = process.env;
  const body: Record<string, unknown> = {};
  body[env.REACTOR_PROMPT_FIELD || "prompt"] = input.caption;
  body[env.REACTOR_IMAGE_FIELD || "image"] = fileId;
  if (env.REACTOR_SECONDS_FIELD !== "") body[env.REACTOR_SECONDS_FIELD || "seconds"] = input.seconds;
  if (env.REACTOR_SEED_FIELD) body[env.REACTOR_SEED_FIELD] = input.seed;
  if (env.REACTOR_EXTRA_INPUT) {
    try {
      Object.assign(body, JSON.parse(env.REACTOR_EXTRA_INPUT));
    } catch {
      throw new Error("REACTOR_EXTRA_INPUT must be a JSON object");
    }
  }
  return body;
}

async function reactorSubmit(input: Pan2Input): Promise<string> {
  const model = process.env.REACTOR_MODEL;
  if (!model) throw new Error("Set REACTOR_MODEL to the PAN 2 / FastPAN2 model name on Reactor");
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
      return { status: "failed", error: g.error?.message ?? `Generation failed${code ? ` (${code})` : ""}.` };
    }
  }
}

async function reactorDownload(id: string): Promise<ArrayBuffer> {
  const g = await reactorGet(id); // fresh signed URLs
  const file = g.files?.find((f) => f.content_type === "video/mp4") ?? g.files?.find((f) => f.name.endsWith(".mp4"));
  if (!file) throw new Error("Reactor returned no video file");
  const res = await call("Reactor file storage", file.url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`Could not download the video (${res.status})`);
  return res.arrayBuffer();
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
      prompt: input.caption,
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
