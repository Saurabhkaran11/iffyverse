import "server-only";

/**
 * Client for the PAN 2 worker (see /pan-worker). PAN 2 / FastPAN2 are open-weight models with no hosted
 * API, so iffyverse talks to a small inference service you run on a GPU machine.
 *   PAN2_API_URL   e.g. https://my-gpu-box.example.com
 *   PAN2_API_TOKEN shared secret, sent as a Bearer token
 * Without PAN2_API_URL the simulator runs in demo mode (no video is generated).
 */

export type Pan2JobStatus = "queued" | "rendering" | "done" | "failed" | "blocked";

export function pan2Enabled() {
  return Boolean(process.env.PAN2_API_URL);
}

function base() {
  return process.env.PAN2_API_URL!.replace(/\/$/, "");
}

function headers(extra: Record<string, string> = {}) {
  const h: Record<string, string> = { ...extra };
  if (process.env.PAN2_API_TOKEN) h.Authorization = `Bearer ${process.env.PAN2_API_TOKEN}`;
  return h;
}

export async function submitPan2Job(input: {
  caption: string;
  image: Buffer;
  imageType: string;
  seconds: number;
  seed: number;
}): Promise<string> {
  const res = await fetch(`${base()}/v1/jobs`, {
    method: "POST",
    headers: headers({ "Content-Type": "application/json" }),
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
  const data = (await res.json()) as { id: string };
  return data.id;
}

export async function getPan2Job(id: string): Promise<{ status: Pan2JobStatus; error?: string }> {
  const res = await fetch(`${base()}/v1/jobs/${encodeURIComponent(id)}`, {
    headers: headers(),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 404) return { status: "failed", error: "The PAN 2 worker lost this job (was it restarted?)." };
  if (!res.ok) throw new Error(`PAN 2 worker status check failed (${res.status})`);
  return (await res.json()) as { status: Pan2JobStatus; error?: string };
}

export async function downloadPan2Video(id: string): Promise<ArrayBuffer> {
  const res = await fetch(`${base()}/v1/jobs/${encodeURIComponent(id)}/video`, {
    headers: headers(),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`Could not download the video (${res.status})`);
  return res.arrayBuffer();
}
