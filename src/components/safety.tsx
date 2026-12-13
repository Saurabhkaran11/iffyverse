"use client";

import { useState, useTransition } from "react";
import { report, toggleBlock } from "@/app/actions/social";

type Target = "post" | "comment" | "message" | "listing" | "user" | "simulation";

/** "Report" control: an inline form, so the reason is required and the result is visible (no silent success). */
export function ReportButton({ type, id, className = "" }: { type: Target; id: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, setState] = useState<"idle" | "done" | string>("idle");
  const [pending, start] = useTransition();

  if (state === "done") return <span className={`text-xs text-zinc-500 ${className}`} role="status">Reported — thanks. Our team will review it.</span>;
  if (!open)
    return (
      <button type="button" className={`text-xs text-zinc-500 hover:text-red-600 ${className}`} onClick={() => setOpen(true)}>
        Report
      </button>
    );
  return (
    <form
      className={`flex w-full flex-wrap items-center gap-2 ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await report(type, id, reason);
          setState(r && "ok" in r ? "done" : (r?.error ?? "Couldn't send the report."));
        });
      }}
    >
      <label htmlFor={`report-${id}`} className="sr-only">Why are you reporting this?</label>
      <input
        id={`report-${id}`}
        className="input flex-1 py-1 text-xs"
        placeholder="What's wrong? (spam, harassment, scam…)"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={500}
        autoFocus
      />
      <button className="btn-secondary py-1 text-xs" disabled={pending || reason.trim().length < 3}>
        {pending ? "Sending…" : "Send report"}
      </button>
      <button type="button" className="text-xs text-zinc-500" onClick={() => setOpen(false)}>Cancel</button>
      {state !== "idle" && <span className="w-full text-xs text-red-600" role="alert">{state}</span>}
    </form>
  );
}

export function BlockButton({ targetId, name, blocked: initial }: { targetId: string; name: string; blocked: boolean }) {
  const [blocked, setBlocked] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn-ghost text-sm text-zinc-500 hover:text-red-600"
      disabled={pending}
      onClick={() => {
        if (!blocked && !confirm(`Block ${name}? You won't be able to message each other, and you'll unfollow each other.`)) return;
        start(async () => setBlocked((await toggleBlock(targetId)).blocked));
      }}
    >
      {blocked ? "Unblock" : "Block"}
    </button>
  );
}
