"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { deleteSimulation, shareSimulation } from "@/app/actions/studio";
import { Badge, FormError } from "@/components/ui";
import { cn, timeAgo } from "@/lib/utils";
import type { ClientSimulation } from "@/lib/simulations";

const EXAMPLES = [
  "the dam on the left gives way",
  "a gust of wind hits the sailboat",
  "the ball is kicked toward the top corner",
  "the robot arm picks up the red cup",
];

type CaptionEvent = {
  event_index: number;
  time_range_sec: string | number[];
  event_description: string;
  camera_motion?: string | { time_range_sec: string; camera_motion: string[] }[];
};
type Caption = { events?: CaptionEvent[] };

function timeLabel(t: CaptionEvent["time_range_sec"]) {
  if (Array.isArray(t)) return `${t[0]}–${t[1]}s`;
  return `${String(t).replace(" to ", "–")}s`;
}

function cameraLabel(c: CaptionEvent["camera_motion"]) {
  if (!c) return "";
  const tags = typeof c === "string" ? [c] : c.flatMap((x) => x.camera_motion ?? []);
  return [...new Set(tags)].filter((t) => t !== "static").map((t) => t.replace(/_/g, " ")).join(", ");
}

export function Simulator({
  universeId,
  initial,
  pan2Connected,
}: {
  universeId: string;
  initial: ClientSimulation[];
  pan2Connected: boolean;
}) {
  const [sims, setSims] = useState(initial);
  const [preview, setPreview] = useState<string | null>(null);
  const [whatIf, setWhatIf] = useState("");
  const [seconds, setSeconds] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Poll unfinished PAN 2 jobs.
  const pending = sims.filter((s) => s.status === "queued" || s.status === "rendering").map((s) => s.id);
  const pendingKey = pending.join(",");
  useEffect(() => {
    if (!pendingKey) return;
    const t = setInterval(async () => {
      for (const id of pendingKey.split(",")) {
        const res = await fetch(`/api/simulations/${id}`, { cache: "no-store" }).catch(() => null);
        if (!res?.ok) continue;
        const updated = (await res.json()) as ClientSimulation;
        setSims((list) => list.map((s) => (s.id === id ? updated : s)));
      }
    }, 4000);
    return () => clearInterval(t);
  }, [pendingKey]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return setError("Choose a starting image.");
    if (file.size > 4 * 1024 * 1024) return setError("Image is too large (max 4 MB).");
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.set("universeId", universeId);
    fd.set("whatIf", whatIf);
    fd.set("seconds", String(seconds));
    fd.set("image", file);
    try {
      const res = await fetch("/api/simulations", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Simulation failed.");
      setSims((list) => [data as ClientSimulation, ...list]);
      setWhatIf("");
      setPreview(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">What-if Simulator</h2>
            <p className="text-sm text-zinc-500">Upload a starting frame, ask &ldquo;what if…&rdquo;, and PAN 2 simulates what happens next.</p>
          </div>
          <Badge className={pan2Connected ? "" : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"}>
            {pan2Connected ? "PAN 2 connected" : "Demo mode"}
          </Badge>
        </div>

        <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
          <label
            className={cn(
              "flex aspect-video cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed text-center text-sm text-zinc-500 transition hover:border-brand-500 sm:aspect-square",
              preview ? "border-transparent" : "border-zinc-300 dark:border-zinc-700",
            )}
          >
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Starting frame" className="h-full w-full object-cover" />
            ) : (
              <span className="px-4">Click to choose a starting image<br /><span className="text-xs">PNG, JPEG or WebP · max 4 MB</span></span>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label="Starting image"
              onChange={(e) => {
                const f = e.target.files?.[0];
                setPreview(f ? URL.createObjectURL(f) : null);
              }}
            />
          </label>
          <div className="space-y-3">
            <div>
              <label htmlFor="whatif" className="label">What if…</label>
              <textarea
                id="whatif"
                value={whatIf}
                onChange={(e) => setWhatIf(e.target.value)}
                rows={3}
                maxLength={500}
                className="input"
                placeholder="…the glass tips over the edge of the table?"
              />
              <div className="mt-1 flex flex-wrap gap-1.5">
                {EXAMPLES.map((ex) => (
                  <button key={ex} type="button" onClick={() => setWhatIf(ex)} className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600 hover:bg-brand-100 hover:text-brand-700 dark:bg-zinc-800 dark:text-zinc-400">
                    {ex}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="seconds" className="label">Length: {seconds} seconds</label>
              <input id="seconds" type="range" min={5} max={20} value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} className="w-full accent-brand-600" />
            </div>
          </div>
        </div>

        {!pan2Connected && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-200">
            PAN 2 isn&apos;t connected yet (set <code>REACTOR_API_KEY</code>, or <code>PAN2_API_URL</code>), so you&apos;ll see the planned simulation and a preview of your image instead of a generated video.
          </p>
        )}
        <FormError message={error} />
        <button className="btn-primary" disabled={busy || whatIf.trim().length < 3 || !preview}>
          {busy ? "Planning the simulation…" : "Simulate"}
        </button>
      </form>

      {sims.map((s) => (
        <SimulationCard key={s.id} sim={s} universeId={universeId} onRemoved={() => setSims((l) => l.filter((x) => x.id !== s.id))} />
      ))}
    </div>
  );
}

function SimulationCard({ sim, universeId, onRemoved }: { sim: ClientSimulation; universeId: string; onRemoved: () => void }) {
  const [pending, start] = useTransition();
  const [shared, setShared] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  let caption: Caption = {};
  try {
    caption = JSON.parse(sim.caption);
  } catch {}
  const statusLabel: Record<ClientSimulation["status"], string> = {
    queued: "Queued",
    rendering: "Rendering on PAN 2…",
    done: sim.mode === "demo" ? "Demo preview" : "Done",
    failed: "Failed",
    blocked: "Blocked by safety filter",
  };
  const shareText = encodeURIComponent(`What if ${sim.whatIf}? I simulated it with the PAN 2 world model on iffyverse 🌍 #PAN2 #WorldModels`);

  return (
    <article className="card space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <Badge
          className={cn(
            sim.status === "failed" || sim.status === "blocked"
              ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
              : sim.mode === "demo"
                ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
                : "",
          )}
        >
          {statusLabel[sim.status]}
        </Badge>
        <span>{sim.seconds}s</span>
        <span className="ml-auto">{timeAgo(sim.createdAt)}</span>
      </div>
      <p className="font-medium">What if {sim.whatIf.replace(/^what if\s*/i, "")}</p>

      <div className="relative aspect-video overflow-hidden rounded-xl bg-zinc-900">
        {sim.videoUrl ? (
          <video src={sim.videoUrl} controls playsInline loop className="h-full w-full object-contain" poster={sim.imageUrl} />
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={sim.imageUrl}
              alt="Starting frame"
              className={cn("h-full w-full object-contain", (sim.mode === "demo" || sim.status === "rendering") && "animate-[slowzoom_10s_ease-in-out_infinite_alternate]")}
            />
            {(sim.status === "queued" || sim.status === "rendering") && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-sm text-white">
                <span className="animate-pulse">{sim.status === "queued" ? "Waiting for a GPU…" : "Simulating…"}</span>
              </div>
            )}
          </>
        )}
      </div>
      {sim.error && <p className="text-sm text-red-600">{sim.error}</p>}

      {caption.events?.length ? (
        <div>
          <button className="text-sm text-brand-600 hover:underline" onClick={() => setShowPlan((v) => !v)}>
            {showPlan ? "Hide" : "Show"} simulation plan ({caption.events.length} events)
          </button>
          {showPlan && (
            <ol className="mt-2 space-y-2 border-l-2 border-brand-200 pl-4 text-sm dark:border-brand-700/50">
              {caption.events.map((e) => (
                <li key={e.event_index}>
                  <span className="font-mono text-xs text-brand-600">{timeLabel(e.time_range_sec)}</span> {e.event_description}
                  {cameraLabel(e.camera_motion) && <span className="text-xs text-zinc-500"> · camera: {cameraLabel(e.camera_motion)}</span>}
                </li>
              ))}
            </ol>
          )}
        </div>
      ) : sim.status === "queued" || sim.status === "rendering" ? (
        <p className="text-sm text-zinc-500">PAN 2 is writing the simulation plan from your photo…</p>
      ) : null}

      <div className="flex flex-wrap gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
        {sim.status === "done" && (
          <>
            <button
              className="btn-secondary text-xs"
              disabled={pending || shared}
              onClick={() =>
                start(async () => {
                  const r = await shareSimulation(sim.id);
                  if (r && "ok" in r) setShared(true);
                })
              }
            >
              {shared ? "Shared to feed ✓" : "Share to feed"}
            </button>
            <a className="btn-secondary text-xs" href={`https://x.com/intent/post?text=${shareText}`} target="_blank" rel="noopener noreferrer">
              Post on X
            </a>
            {sim.videoUrl && (
              <a className="btn-secondary text-xs" href={sim.videoUrl} download>
                Download video
              </a>
            )}
          </>
        )}
        <button
          className="btn-ghost ml-auto text-xs text-zinc-500 hover:text-red-600"
          disabled={pending}
          onClick={() =>
            confirm("Delete this simulation?") &&
            start(async () => {
              await deleteSimulation(sim.id, universeId);
              onRemoved();
            })
          }
        >
          Delete
        </button>
      </div>
    </article>
  );
}
