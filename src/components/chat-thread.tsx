"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn, timeAgo } from "@/lib/utils";
import { ReportButton } from "@/components/safety";

export type ChatMessage = {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
  clientId: string | null;
  listingId: string | null;
  listingTitle: string | null;
};

type Pending = { clientId: string; body: string; state: "sending" | "failed"; error?: string };

const POLL_MS = 3000;

/**
 * Live one-to-one conversation. Messages are stored in Postgres first; this component polls a small JSON endpoint
 * with a time cursor while the tab is visible, merges by id (so nothing is shown twice), and sends with a
 * browser-generated id so a retry after a network error can never create a duplicate.
 */
export function ChatThread({
  username,
  meId,
  otherName,
  initial,
  initialSeenAt,
  initialHasMore,
  initialBlocked,
}: {
  username: string;
  meId: string;
  otherName: string;
  initial: ChatMessage[];
  initialSeenAt: string | null;
  initialHasMore: boolean;
  initialBlocked: boolean;
}) {
  const [msgs, setMsgs] = useState<ChatMessage[]>(initial);
  const [pending, setPending] = useState<Pending[]>([]);
  const [seenAt, setSeenAt] = useState(initialSeenAt);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [blocked, setBlocked] = useState(initialBlocked);
  const [offline, setOffline] = useState(false);
  const [draft, setDraft] = useState("");
  const [loadingOlder, setLoadingOlder] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const api = `/api/messages/${encodeURIComponent(username)}`;

  const merge = useCallback((incoming: ChatMessage[]) => {
    if (!incoming.length) return;
    setMsgs((list) => {
      const byId = new Map(list.map((m) => [m.id, m]));
      for (const m of incoming) byId.set(m.id, m);
      return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    });
    // A pending bubble disappears once the server copy (same clientId) arrives.
    const ids = new Set(incoming.map((m) => m.clientId).filter(Boolean));
    setPending((p) => p.filter((x) => !ids.has(x.clientId)));
  }, []);

  const latest = msgs.at(-1)?.createdAt;
  const poll = useCallback(async () => {
    const after = latest ?? new Date(0).toISOString();
    try {
      const res = await fetch(`${api}?after=${encodeURIComponent(after)}`, { cache: "no-store" });
      if (res.status === 401) return router.push("/login");
      if (!res.ok) throw new Error();
      const data = await res.json();
      merge(data.messages);
      setSeenAt(data.seenAt);
      setBlocked(data.blocked);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [api, latest, merge, router]);

  // Poll while visible; catch up immediately when the tab returns or the network comes back. Cleaned up on unmount.
  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && poll();
    const t = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, [poll]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [msgs.length, pending.length]);

  async function send(body: string, clientId: string) {
    setPending((p) => [...p.filter((x) => x.clientId !== clientId), { clientId, body, state: "sending" }]);
    try {
      const res = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body, clientId }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Couldn't send.");
      merge([data.message]);
    } catch (err) {
      const error = err instanceof Error && err.message !== "Failed to fetch" ? err.message : "Not sent — check your connection.";
      setPending((p) => p.map((x) => (x.clientId === clientId ? { ...x, state: "failed", error } : x)));
    }
  }

  async function loadOlder() {
    if (!msgs.length) return;
    setLoadingOlder(true);
    try {
      const res = await fetch(`${api}?before=${encodeURIComponent(msgs[0].createdAt)}`, { cache: "no-store" });
      const data = await res.json();
      merge(data.messages);
      setHasMore(data.hasMore);
    } finally {
      setLoadingOlder(false);
    }
  }

  const lastMine = [...msgs].reverse().find((m) => m.senderId === meId);
  const lastMineSeen = !!(lastMine && seenAt && lastMine.createdAt <= seenAt);

  return (
    <>
      <div className="card flex flex-1 flex-col overflow-y-auto" aria-live="polite" aria-label={`Conversation with ${otherName}`}>
        <div className="space-y-2">
          {hasMore && (
            <div className="text-center">
              <button className="btn-ghost text-xs" onClick={loadOlder} disabled={loadingOlder}>
                {loadingOlder ? "Loading…" : "Load earlier messages"}
              </button>
            </div>
          )}
          {msgs.length === 0 && pending.length === 0 && <p className="py-10 text-center text-sm text-zinc-500">Say hi to {otherName}!</p>}
          {msgs.map((m) => {
            const mine = m.senderId === meId;
            return (
              <div key={m.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
                {m.listingId && m.listingTitle && (
                  <Link href={`/market/${m.listingId}`} className="mb-0.5 text-xs text-brand-600 hover:underline">
                    Re: {m.listingTitle}
                  </Link>
                )}
                <div className={cn("max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm", mine ? "bg-brand-600 text-white" : "bg-zinc-100 dark:bg-zinc-800")}>
                  {m.body}
                </div>
                <span className="mt-0.5 text-[10px] text-zinc-500">
                  {timeAgo(new Date(m.createdAt))}
                  {m.id === lastMine?.id && (lastMineSeen ? " · Seen" : " · Sent")}
                </span>
                {!mine && <ReportButton type="message" id={m.id} className="text-[10px]" />}
              </div>
            );
          })}
          {pending.map((p) => (
            <div key={p.clientId} className="flex flex-col items-end">
              <div className={cn("max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm text-white", p.state === "failed" ? "bg-red-500" : "bg-brand-600/60")}>{p.body}</div>
              {p.state === "sending" ? (
                <span className="mt-0.5 text-[10px] text-zinc-500">Sending…</span>
              ) : (
                <span className="mt-0.5 flex gap-2 text-[10px] text-red-600">
                  {p.error}
                  <button className="font-semibold underline" onClick={() => send(p.body, p.clientId)}>Retry</button>
                  <button className="underline" onClick={() => setPending((x) => x.filter((y) => y.clientId !== p.clientId))}>Discard</button>
                </span>
              )}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      </div>
      {offline && <p className="mt-2 text-center text-xs text-amber-700 dark:text-amber-300">Reconnecting… new messages will appear when you&rsquo;re back online.</p>}
      <div className="mt-3">
        {blocked ? (
          <p className="rounded-xl bg-zinc-100 p-3 text-center text-sm text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">You can&rsquo;t message each other. Unblock from their profile to continue.</p>
        ) : (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const body = draft.trim();
              if (!body) return;
              setDraft("");
              send(body, crypto.randomUUID());
            }}
          >
            <label htmlFor="chat-input" className="sr-only">Message {otherName}</label>
            <textarea
              id="chat-input"
              className="input min-h-10 flex-1 resize-none"
              rows={1}
              maxLength={2000}
              value={draft}
              placeholder={`Message ${otherName}`}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <button className="btn-primary" disabled={!draft.trim()}>Send</button>
          </form>
        )}
      </div>
    </>
  );
}
