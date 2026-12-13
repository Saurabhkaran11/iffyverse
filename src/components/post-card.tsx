"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { addComment, deleteComment, deletePost, toggleLike } from "@/app/actions/social";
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
  const isMine = post.author.id === viewerId;

  return (
    <article className="card">
      <div className="flex gap-3">
        <Link href={`/u/${post.author.username}`}>
          <Avatar user={post.author} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-sm">
            <Link href={`/u/${post.author.username}`} className="font-semibold hover:underline">
              {post.author.name}
            </Link>
            <span className="truncate text-zinc-500">@{post.author.username}</span>
            <span className="text-zinc-400">· {timeAgo(post.createdAt)}</span>
            {isMine ? (
              <button
                className="ml-auto text-xs text-zinc-500 hover:text-red-600"
                onClick={() => confirm("Delete this post?") && startTransition(() => deletePost(post.id))}
              >
                Delete
              </button>
            ) : (
              <ReportButton type="post" id={post.id} className="ml-auto" />
            )}
          </div>
          <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{post.body}</p>
          {post.videoUrl && (
            <video src={post.videoUrl} controls playsInline loop muted className="mt-3 max-h-96 w-full rounded-xl border border-zinc-200 bg-black dark:border-zinc-800" />
          )}
          {post.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={post.imageUrl} alt="" className="mt-3 max-h-96 w-full rounded-xl border border-zinc-200 object-cover dark:border-zinc-800" />
          )}
          <div className="mt-3 flex gap-5 text-sm text-zinc-500">
            <button
              aria-pressed={like.liked}
              aria-label={`${like.liked ? "Unlike" : "Like"} (${like.count} ${like.count === 1 ? "like" : "likes"})`}
              className={cn("flex items-center gap-1.5 hover:text-pink-600", like.liked && "text-pink-600")}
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
              className="flex items-center gap-1.5 hover:text-brand-600"
              aria-expanded={open}
              aria-label={`Comments (${post.comments.length})`}
              onClick={() => setOpen((v) => !v)}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="M4 4h16v12H8l-4 4z" />
              </svg>
              {post.comments.length}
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
