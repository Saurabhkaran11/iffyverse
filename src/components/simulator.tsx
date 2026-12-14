"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { deleteSimulation, shareSimulation } from "@/app/actions/studio";
import { Badge, FormError } from "@/components/ui";
import { cn, timeAgo } from "@/lib/utils";
import type { ClientSimulation } from "@/lib/simulations";

// Real-world what-ifs, grouped by who asks them. Each describes a change, not the scene (the photo is the scene).
const EXAMPLES = [
  { tag: "Safety", text: "someone bumps the shelf and the top boxes start to slide off" },
  { tag: "Physics class", text: "the ball is released and rolls down the ramp into the blocks" },
  { tag: "Sports", text: "the ball is kicked low toward the left corner of the goal" },
  { tag: "Weather", text: "a strong gust of wind sweeps across the scene from the left" },
  { tag: "Robotics", text: "a robot arm reaches in and lifts the cup straight up" },
  { tag: "Kitchen", text: "the glass is knocked over and water spreads across the counter" },
];

/** PAN 2's fixed frame size. Photos are cropped and scaled to it here, so the preview is exactly what PAN 2 sees. */
const FRAME_W = 1248;
const FRAME_H = 704;

async function toPan2Frame(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("This image format can't be read here. Use a JPEG, PNG or WebP photo.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = FRAME_W;
  canvas.height = FRAME_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser can't prepare this image.");
  // Centre-crop to 16:9, then scale (same framing FastPAN2 would apply, but visible to the user).
  const scale = Math.max(FRAME_W / bitmap.width, FRAME_H / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (FRAME_W - w) / 2, (FRAME_H - h) / 2, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("Your browser can't prepare this image.");
  return blob;
}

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
  canChain,
  quotaLeft,
}: {
  universeId: string;
  initial: ClientSimulation[];
  pan2Connected: boolean;
  /** True when the PAN 2 backend returns each clip's last frame, which follow-up scenes start from. */
  canChain: boolean;
  /** Simulations this user can still start right now (hourly, daily and site-wide caps combined). */
  quotaLeft: number;
}) {
  const [sims, setSims] = useState(initial);
  const [left, setLeft] = useState(quotaLeft);
  const [preview, setPreview] = useState<string | null>(null);
  const [whatIf, setWhatIf] = useState("");
  const [seconds, setSeconds] = useState(8);
  const [frame, setFrame] = useState<Blob | null>(null);
  const [lowRes, setLowRes] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Follow-up scenes: each starts from the last frame of the one before, as soon as that one finishes.
  const [scenesText, setScenesText] = useState("");
  const [queue, setQueue] = useState<SceneQueue | null>(null);
  const advancing = useRef(false);
  const [sequence, setSequence] = useState<ClientSimulation[] | null>(null);
  const followUps = canChain ? parseScenes(scenesText) : [];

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

  /** Starts a clip from the last frame of a finished one. */
  async function startContinuation(parentId: string, next: string, secs: number): Promise<{ id?: string; error?: string }> {
    const fd = new FormData();
    fd.set("universeId", universeId);
    fd.set("whatIf", next);
    fd.set("seconds", String(secs));
    fd.set("parentId", parentId);
    try {
      const res = await fetch("/api/simulations", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) return { error: data.error ?? "Simulation failed." };
      setSims((list) => [data as ClientSimulation, ...list]);
      setLeft((n) => Math.max(0, n - 1));
      return { id: (data as ClientSimulation).id };
    } catch {
      return { error: "Network error. Please try again." };
    }
  }

  /** "What next?": continue a finished simulation from its last frame. Returns an error message or null. */
  async function continueFrom(parentId: string, next: string, secs: number): Promise<string | null> {
    const r = await startContinuation(parentId, next, secs);
    if (!r.error) window.scrollTo({ top: 0, behavior: "smooth" });
    return r.error ?? null;
  }

  // Advance the scene queue when the clip it is waiting on finishes.
  const headStatus = queue ? sims.find((x) => x.id === queue.afterId)?.status : undefined;
  useEffect(() => {
    if (!queue || queue.error || !headStatus || advancing.current) return;
    if (headStatus === "queued" || headStatus === "rendering") return;
    advancing.current = true;
    (async () => {
      const done = queue.total - queue.scenes.length;
      if (headStatus !== "done") {
        setQueue({ ...queue, error: `Scene ${done} didn't finish, so the remaining ${queue.scenes.length} weren't started.` });
      } else {
        const [next, ...rest] = queue.scenes;
        const r = await startContinuation(queue.afterId, next, queue.seconds);
        if (r.error || !r.id) setQueue({ ...queue, error: `Scene ${done + 1} couldn't start: ${r.error ?? "unknown error"}` });
        else setQueue(rest.length ? { ...queue, afterId: r.id, scenes: rest } : null);
      }
      advancing.current = false;
    })();
    // startContinuation only uses stable setters and universeId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [headStatus, queue]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!frame) return setError("Choose a starting image.");
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.set("universeId", universeId);
    fd.set("whatIf", whatIf);
    fd.set("seconds", String(seconds));
    fd.set("image", frame, "start.jpg");
    try {
      const res = await fetch("/api/simulations", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Simulation failed.");
      setSims((list) => [data as ClientSimulation, ...list]);
      setLeft((n) => Math.max(0, n - 1));
      if (followUps.length) setQueue({ afterId: (data as ClientSimulation).id, scenes: followUps, seconds, total: followUps.length + 1 });
      setScenesText("");
      setWhatIf("");
      setPreview(null);
      setFrame(null);
      setLowRes(false);
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function pickFile(f: File | undefined, input?: HTMLInputElement) {
    setError(null);
    setFrame(null);
    setPreview(null);
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      setError("Please choose a photo (JPEG, PNG, HEIC or WebP).");
      return;
    }
    try {
      const blob = await toPan2Frame(f);
      const probe = await createImageBitmap(f).catch(() => null);
      setLowRes(!!probe && (probe.width < 640 || probe.height < 360));
      probe?.close();
      setFrame(blob);
      setPreview(URL.createObjectURL(blob));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read that image.");
      if (input) input.value = "";
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={submit} className="hero space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow text-brand-200">PAN 2 world model</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-white">What-if Simulator</h2>
            <p className="mt-1 text-sm text-zinc-300">1. Upload a starting photo · 2. Ask &ldquo;what if…&rdquo; · 3. Watch what happens next.</p>
          </div>
          <Badge className={pan2Connected ? "" : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"}>
            {pan2Connected ? "PAN 2 connected" : "Demo mode"}
          </Badge>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <label
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              pickFile(e.dataTransfer.files?.[0]);
            }}
            className={cn(
              "group relative flex aspect-video cursor-pointer items-center justify-center overflow-hidden rounded-2xl border text-center text-sm transition",
              preview ? "border-white/10" : "border-dashed border-white/20 bg-zinc-950/40 hover:border-brand-400/70 hover:bg-brand-500/[0.06]",
              dragging && "border-brand-400 bg-brand-500/10",
            )}
          >
            {preview ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt="Starting frame" className="h-full w-full object-cover" />
                <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-snow opacity-0 backdrop-blur transition group-hover:opacity-100">Change photo</span>
              </>
            ) : (
              <span className="flex max-w-full flex-col items-center px-4 text-center text-zinc-400">
                <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-brand-500/30 bg-brand-500/15 text-brand-200" aria-hidden>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg>
                </span>
                <span className="font-medium text-white">Drop a photo or click to upload</span>
                <span className="mt-1 text-xs text-balance">JPEG, PNG or HEIC, any size. We crop it to 16:9.</span>
              </span>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label="Starting image"
              onChange={(e) => pickFile(e.target.files?.[0], e.target)}
            />
          </label>
          {preview && (
            <p className={cn("text-xs sm:col-start-1", lowRes ? "text-amber-700 dark:text-amber-300" : "text-zinc-500")}>
              {lowRes ? "This photo is small, so the video may look soft. A larger photo works better." : "This is the exact first frame PAN 2 will use (16:9)."}
            </p>
          )}
          <div className="space-y-3 sm:col-start-2 sm:row-start-1 sm:row-span-2">
            <div>
              <label htmlFor="whatif" className="label">What if…</label>
              <textarea
                id="whatif"
                value={whatIf}
                onChange={(e) => setWhatIf(e.target.value)}
                rows={3}
                maxLength={500}
                className="input bg-zinc-950/50 text-[15px]"
                placeholder="…the glass tips over the edge of the table?"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EXAMPLES.map((ex) => (
                  <button key={ex.text} type="button" onClick={() => setWhatIf(ex.text)} title={ex.text} aria-pressed={whatIf === ex.text} className={cn(whatIf === ex.text ? "chip-active" : "chip", "min-h-7 max-w-full rounded-xl px-2.5 text-left text-xs")}>
                    <span><span className="font-medium">{ex.tag}:</span> {ex.text}</span>
                  </button>
                ))}
              </div>
            </div>
            {canChain && <details className="group rounded-[var(--radius-control)] border border-white/10 bg-white/[0.02] px-3.5 py-2.5">
              <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-zinc-200 [&::-webkit-details-marker]:hidden">
                <span>Make it a multi-scene video {followUps.length > 0 && <span className="text-brand-300">· {followUps.length + 1} scenes</span>}</span>
                <span className="text-zinc-500 transition group-open:rotate-180" aria-hidden>⌄</span>
              </summary>
              <label htmlFor="scenes" className="mt-3 block text-xs text-zinc-400">
                What happens after that? One scene per line (up to {MAX_FOLLOW_UPS}). Each scene starts from the last frame of the one before and uses one simulation.
              </label>
              <textarea
                id="scenes"
                value={scenesText}
                onChange={(e) => setScenesText(e.target.value)}
                rows={3}
                className="input mt-2 bg-zinc-950/50"
                placeholder={"the ball bounces off the wall\nit rolls under the sofa and stops"}
              />
              {followUps.length + 1 > left && left > 0 && (
                <p className="mt-2 text-xs text-amber-300">You have {left} simulation{left === 1 ? "" : "s"} left, so only the first {left} scene{left === 1 ? "" : "s"} can run right now.</p>
              )}
            </details>}
            <div>
              <label htmlFor="seconds" className="label">Length: {seconds} seconds{followUps.length > 0 ? " per scene" : ""}</label>
              <input id="seconds" type="range" min={5} max={20} value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} className="w-full accent-brand-500" />
              <p className="mt-1 text-xs text-zinc-500">Tip: one or two actions for 5–8 seconds; a sequence of events for 15–20.</p>
            </div>
          </div>
        </div>

        {!pan2Connected && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-200">
            PAN 2 isn&apos;t connected yet (set <code>REACTOR_API_KEY</code>, or <code>PAN2_API_URL</code>), so you&apos;ll see the planned simulation and a preview of your image instead of a generated video.
          </p>
        )}
        <FormError message={error} />
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primary min-h-12 px-6 text-[15px]" disabled={busy || whatIf.trim().length < 3 || !preview}>
            {busy ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-snow/30 border-t-snow" aria-hidden />
                Planning the simulation…
              </>
            ) : (
              <>✦ Simulate</>
            )}
          </button>
          {!preview && <span className="text-xs text-zinc-400">Add a photo to start.</span>}
          {preview && whatIf.trim().length < 3 && <span className="text-xs text-zinc-400">Now describe what changes.</span>}
          <span className={cn("ml-auto text-xs", left === 0 ? "text-amber-300" : "text-zinc-500")} aria-live="polite">
            {left === 0 ? "No simulations left right now. More free up within the hour or day." : `${left} simulation${left === 1 ? "" : "s"} left`}
          </span>
        </div>
      </form>

      {queue && (
        <div className={cn("card flex flex-wrap items-center gap-3 text-sm", queue.error ? "border-amber-400/40" : "border-brand-500/40")} role="status">
          {!queue.error && <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-brand-400/30 border-t-brand-400" aria-hidden />}
          <p className="min-w-0 flex-1 text-zinc-200">
            {queue.error ?? (
              <>
                <b className="text-white">Scene {queue.total - queue.scenes.length} of {queue.total} is simulating.</b> Scene {queue.total - queue.scenes.length + 1} starts by itself when it finishes. Keep this tab open.
              </>
            )}
          </p>
          <button type="button" className="btn-ghost text-xs" onClick={() => setQueue(null)}>
            {queue.error ? "Dismiss" : "Cancel remaining scenes"}
          </button>
        </div>
      )}

      {sequence && <SequencePlayer clips={sequence} onClose={() => setSequence(null)} />}

      {sims.map((s) => (
        <SimulationCard
          key={s.id}
          sim={s}
          universeId={universeId}
          parentWhatIf={s.parentId ? sims.find((p) => p.id === s.parentId)?.whatIf : undefined}
          chain={chainFor(s, sims)}
          onPlaySequence={setSequence}
          onContinue={continueFrom}
          onRemoved={() => setSims((l) => l.filter((x) => x.id !== s.id))}
        />
      ))}
    </div>
  );
}

const MAX_FOLLOW_UPS = 5;
type SceneQueue = { afterId: string; scenes: string[]; seconds: number; total: number; error?: string };

/** One scene per line; ignores blanks and lines too short or long for the API. */
function parseScenes(text: string) {
  return text
    .split("\n")
    .map((l) => l.trim().replace(/^[-•\d.)\s]+/, ""))
    .filter((l) => l.length >= 3 && l.length <= 500)
    .slice(0, MAX_FOLLOW_UPS);
}

/** The finished clips from the first scene up to this one, when this one ends a chain of two or more. */
function chainFor(sim: ClientSimulation, all: ClientSimulation[]): ClientSimulation[] | null {
  if (!sim.videoUrl || !sim.parentId || all.some((x) => x.parentId === sim.id)) return null;
  const chain = [sim];
  for (let cur = sim; cur.parentId; ) {
    const parent = all.find((x) => x.id === cur.parentId);
    if (!parent?.videoUrl) break;
    chain.unshift(parent);
    cur = parent;
  }
  return chain.length > 1 ? chain : null;
}

/** Plays chained clips back to back as one film. Nothing is re-encoded: each clip is the original file. */
function SequencePlayer({ clips, onClose }: { clips: ClientSimulation[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState(0);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);
  const clip = clips[i];
  const total = clips.reduce((n, c) => n + c.seconds, 0);
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      aria-label="Full sequence"
      className="m-auto w-[min(56rem,calc(100vw-2rem))] bg-transparent p-0 text-zinc-100 backdrop:bg-black/80 backdrop:backdrop-blur-sm"
    >
      <div className="card space-y-3 bg-zinc-900 p-3 md:p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow">Full sequence · {clips.length} scenes · {total}s</p>
          <button type="button" className="btn-ghost min-h-8 px-2 text-xs" onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <div className="media aspect-video">
          <video
            key={clip.id}
            src={clip.videoUrl!}
            poster={clip.imageUrl}
            autoPlay
            controls
            playsInline
            onEnded={() => setI((n) => (n + 1 < clips.length ? n + 1 : n))}
            className="h-full w-full object-contain"
          />
        </div>
        <p className="text-sm text-zinc-200" aria-live="polite">
          <b className="text-white">Scene {i + 1} of {clips.length}:</b> what if {clip.whatIf}
        </p>
        <ol className="flex gap-2 overflow-x-auto pb-1">
          {clips.map((c, n) => (
            <li key={c.id} className="shrink-0">
              <button type="button" onClick={() => setI(n)} aria-current={n === i ? "step" : undefined} className={cn(n === i ? "chip-active" : "chip", "max-w-56 text-xs")}>
                <span className="truncate">{n + 1}. {c.whatIf}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </dialog>
  );
}

function SimulationCard({
  sim,
  universeId,
  parentWhatIf,
  chain,
  onPlaySequence,
  onContinue,
  onRemoved,
}: {
  sim: ClientSimulation;
  universeId: string;
  parentWhatIf?: string;
  /** Set when this clip ends a chain of two or more finished clips. */
  chain: ClientSimulation[] | null;
  onPlaySequence: (clips: ClientSimulation[]) => void;
  onContinue: (parentId: string, whatIf: string, seconds: number) => Promise<string | null>;
  onRemoved: () => void;
}) {
  const [pending, start] = useTransition();
  const [nextOpen, setNextOpen] = useState(false);
  const [next, setNext] = useState("");
  const [nextBusy, setNextBusy] = useState(false);
  const [nextError, setNextError] = useState<string | null>(null);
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
      {sim.parentId && (
        <p className="text-xs text-brand-300">
          ↳ Continues from the end of {parentWhatIf ? <>&ldquo;{parentWhatIf.replace(/^what if\s*/i, "")}&rdquo;</> : "an earlier simulation"}
        </p>
      )}
      <p className="font-medium">What if {sim.whatIf.replace(/^what if\s*/i, "")}</p>

      <div className="media relative aspect-video">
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
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/50 text-sm text-snow backdrop-blur-[2px]" role="status">
                <span className="h-8 w-8 animate-spin rounded-full border-2 border-snow/20 border-t-snow" aria-hidden />
                <span>{sim.status === "queued" ? "Waiting for a GPU…" : "PAN 2 is simulating — this can take a minute or two"}</span>
              </div>
            )}
          </>
        )}
      </div>
      {sim.error && <p className="text-sm text-red-600">{sim.error}</p>}

      {caption.events?.length ? (
        <div>
          <button className="text-sm text-brand-300 hover:underline" onClick={() => setShowPlan((v) => !v)}>
            {showPlan ? "Hide" : "Show"} simulation plan ({caption.events.length} events)
          </button>
          {showPlan && (
            <ol className="mt-2 space-y-2 border-l-2 border-brand-200 pl-4 text-sm dark:border-brand-700/50">
              {caption.events.map((e) => (
                <li key={e.event_index}>
                  <span className="font-mono text-xs text-brand-300">{timeLabel(e.time_range_sec)}</span> {e.event_description}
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
            {chain && (
              <button className="btn-secondary text-xs" onClick={() => onPlaySequence(chain)}>
                ▶ Play all {chain.length} scenes
              </button>
            )}
            {sim.lastFrameUrl && (
              <button className="btn-primary text-xs" aria-expanded={nextOpen} onClick={() => setNextOpen((v) => !v)}>
                What next? →
              </button>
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

      {nextOpen && sim.lastFrameUrl && (
        <form
          className="space-y-2 rounded-xl bg-brand-50 p-3 dark:bg-brand-700/20"
          onSubmit={async (e) => {
            e.preventDefault();
            setNextBusy(true);
            setNextError(null);
            const err = await onContinue(sim.id, next, 5);
            setNextBusy(false);
            if (err) return setNextError(err);
            setNext("");
            setNextOpen(false);
          }}
        >
          <label htmlFor={`next-${sim.id}`} className="label">
            Pick up where this clip ends. What happens next?
          </label>
          <div className="flex gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sim.lastFrameUrl} alt="Last frame of this clip" className="hidden h-14 rounded-md sm:block" />
            <input
              id={`next-${sim.id}`}
              className="input flex-1"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              placeholder="e.g. someone walks in and picks up the ball"
              maxLength={500}
              autoFocus
            />
            <button className="btn-primary" disabled={nextBusy || next.trim().length < 3}>
              {nextBusy ? "Planning…" : "Simulate"}
            </button>
          </div>
          <FormError message={nextError} />
        </form>
      )}
    </article>
  );
}
