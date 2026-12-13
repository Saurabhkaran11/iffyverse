"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { addComment, deleteComment, deletePost, editPost, toggleLike, toggleSave } from "@/app/actions/social";
import { ReportButton } from "@/components/safety";
import { Avatar } from "@/components/ui";
import { cn, timeAgo } from "@/lib/utils";
import type { FeedPost } from "@/lib/queries";

export function PostCard({ post, viewerId }: { post: FeedPost; viewerId: string }) {
  const [, startTransition] = useTransition();
  const [like, setLike] = useOptimistic(
    { liked: post.liked, count: post.likeCount },
    (s) => ({ liked: !s.liked, count: s.count + (s.liked ? -1 : 1) }),
  );
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useOptimistic(post.saved, (s) => !s);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, startEdit] = useTransition();
  const isMine = post.author.id === viewerId;

  return (
    <article className="card">
      <div className="flex gap-3">
        <Link href={`/u/${post.author.username}`}>
          <Avatar user={post.author} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1 leading-tight">
              <Link href={`/u/${post.author.username}`} className="text-[15px] font-semibold text-white hover:underline">
                {post.author.name}
              </Link>
              <p className="truncate text-[13px] text-zinc-500">
                @{post.author.username} · <time dateTime={new Date(post.createdAt).toISOString()}>{timeAgo(post.createdAt)}</time>
                {post.editedAt && " · edited"}
              </p>
            </div>
            <details className="relative">
              <summary className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-white [&::-webkit-details-marker]:hidden" aria-label="Post options">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
              </summary>
              <div className="absolute right-0 z-20 mt-1 min-w-40 rounded-xl border border-white/10 bg-zinc-900 p-1.5 shadow-[var(--shadow-raised)]">
                {isMine ? (
                  <>
                    <button className="btn-ghost w-full justify-start text-[13px]" onClick={(e) => { setEditing((v) => !v); e.currentTarget.closest("details")?.removeAttribute("open"); }}>
                      {editing ? "Cancel edit" : "Edit post"}
                    </button>
                    <button
                      className="btn-ghost w-full justify-start text-[13px] text-red-300 hover:text-red-200"
                      onClick={() => confirm("Delete this post?") && startTransition(() => deletePost(post.id))}
                    >
                      Delete post
                    </button>
                  </>
                ) : (
                  <div className="px-2 py-1"><ReportButton type="post" id={post.id} /></div>
                )}
              </div>
            </details>
          </div>
          {editing ? (
            <form
              className="mt-2 space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                startEdit(async () => {
                  const r = await editPost(post.id, draft);
                  if (r && "error" in r && r.error) return setEditError(r.error);
                  setEditError(null);
                  setEditing(false);
                });
              }}
            >
              <label htmlFor={`edit-${post.id}`} className="sr-only">Edit post</label>
              <textarea id={`edit-${post.id}`} className="input" rows={3} maxLength={1000} value={draft} onChange={(e) => setDraft(e.target.value)} />
              {editError && <p className="text-xs text-red-600" role="alert">{editError}</p>}
              <button className="btn-primary text-xs" disabled={savingEdit || !draft.trim()}>{savingEdit ? "Saving…" : "Save changes"}</button>
            </form>
          ) : (
            <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{post.body}</p>
          )}
          {post.videoUrl && (
            <video src={post.videoUrl} controls playsInline loop muted preload="metadata" className="media mt-3 aspect-video w-full object-contain" />
          )}
          {post.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={post.imageUrl} alt={`Image shared by ${post.author.name}`} loading="lazy" className="media mt-3 max-h-[32rem] w-full object-cover" />
          )}
          <div className="mt-2 flex items-center gap-2 text-sm text-zinc-400">
            <button
              aria-pressed={like.liked}
              aria-label={`${like.liked ? "Unlike" : "Like"} (${like.count} ${like.count === 1 ? "like" : "likes"})`}
              className={cn("flex min-h-9 items-center gap-1.5 rounded-full px-2 -ml-2 transition hover:bg-blush/10 hover:text-blush", like.liked && "text-blush")}
              onClick={() =>
                startTransition(async () => {
                  setLike(null);
                  await toggleLike(post.id);
                })
              }
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill={like.liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="M12 21s-7.5-4.6-9.5-9.3C1.2 8.5 3.4 5 7 5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.6 0 5.8 3.5 4.5 6.7C19.5 16.4 12 21 12 21z" />
              </svg>
              {like.count}
            </button>
            <button
              className="flex min-h-9 items-center gap-1.5 rounded-full px-2 transition hover:bg-brand-500/10 hover:text-brand-300"
              aria-expanded={open}
              aria-label={`Comments (${post.comments.length})`}
              onClick={() => setOpen((v) => !v)}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="M4 4h16v12H8l-4 4z" />
              </svg>
              {post.comments.length}
            </button>
            <ShareButton post={post} />
            <button
              aria-pressed={saved}
              className={cn("ml-auto flex min-h-9 items-center gap-1.5 rounded-full px-2 transition hover:bg-brand-500/10 hover:text-brand-300", saved && "text-brand-300")}
              onClick={() =>
                startTransition(async () => {
                  setSaved(null);
                  await toggleSave(post.id);
                })
              }
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="M6 3h12v18l-6-4-6 4z" />
              </svg>
              {saved ? "Saved" : "Save"}
            </button>
          </div>

          {open && (
            <div className="mt-3 space-y-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
              {post.comments.map((c) => (
                <div key={c.id} className="flex gap-2 text-sm">
                  <Avatar user={c.author} size={28} />
                  <div className="min-w-0 flex-1 rounded-xl bg-zinc-100 px-3 py-2 dark:bg-zinc-800">
                    <div className="flex items-center gap-2">
                      <Link href={`/u/${c.author.username}`} className="font-medium hover:underline">
                        {c.author.name}
                      </Link>
                      <span className="text-xs text-zinc-400">{timeAgo(c.createdAt)}</span>
                      {c.author.id === viewerId && (
                        <button className="ml-auto text-xs text-zinc-400 hover:text-red-600" onClick={() => startTransition(() => deleteComment(c.id))}>
                          Delete
                        </button>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap break-words">{c.body}</p>
                  </div>
                </div>
              ))}
              <form
                action={async (fd) => {
                  await addComment(post.id, fd);
                }}
                className="flex gap-2"
              >
                <input name="body" className="input" placeholder="Write a comment…" maxLength={500} required aria-label="Comment" />
                <button className="btn-primary">Reply</button>
              </form>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

/** Native share sheet where available, otherwise copies a link to the author's page. */
function ShareButton({ post }: { post: FeedPost }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="flex min-h-9 items-center gap-1.5 rounded-full px-2 transition hover:bg-signal/10 hover:text-signal"
      onClick={async () => {
        const url = `${location.origin}/u/${post.author.username}`;
        const text = post.body.slice(0, 140);
        try {
          if (navigator.share) await navigator.share({ title: `${post.author.name} on iffyverse`, text, url });
          else {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }
        } catch {
          /* share sheet dismissed */
        }
      }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
        <path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
      </svg>
      <span aria-live="polite">{copied ? "Link copied" : "Share"}</span>
    </button>
  );
}
