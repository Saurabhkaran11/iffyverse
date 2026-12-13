"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { FeedPost } from "@/lib/queries";
import { PostCard } from "@/components/post-card";
import { Avatar } from "@/components/ui";
import { cn, timeAgo } from "@/lib/utils";

/** Video that previews on hover/focus (muted), unless the user prefers reduced motion. */
function PreviewVideo({ src, className }: { src: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const play = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    ref.current?.play().catch(() => {});
  };
  const stop = () => {
    const v = ref.current;
    if (v) { v.pause(); v.currentTime = 0; }
  };
  return (
    <video
      ref={ref}
      src={`${src}#t=0.1`}
      muted
      playsInline
      loop
      preload="metadata"
      onMouseEnter={play}
      onMouseLeave={stop}
      onFocus={play}
      onBlur={stop}
      className={className}
      aria-hidden
    />
  );
}

function Tile({ post, onOpen, tall }: { post: FeedPost; onOpen: () => void; tall?: boolean }) {
  return (
    <button
      onClick={onOpen}
      className="group relative mb-4 block w-full break-inside-avoid overflow-hidden rounded-2xl border border-white/[0.07] bg-zinc-900 text-left shadow-[var(--shadow-card)] transition duration-200 hover:border-brand-500/40 hover:shadow-[var(--shadow-raised)]"
      aria-label={`Open post by ${post.author.name}: ${post.body.slice(0, 80)}`}
    >
      {post.videoUrl ? (
        <PreviewVideo src={post.videoUrl} className="aspect-video w-full object-cover" />
      ) : post.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.imageUrl} alt="" loading="lazy" className={cn("w-full object-cover transition duration-500 group-hover:scale-[1.03]", tall ? "aspect-[4/5]" : "aspect-[4/3]")} />
      ) : null}
      {post.videoUrl && (
        <span className="absolute left-3 top-3 rounded-full border border-white/15 bg-black/50 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">
          ▶ PAN 2 clip
        </span>
      )}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 pt-10">
        <p className="line-clamp-2 text-sm font-medium text-white">{post.body}</p>
        <div className="mt-2 flex items-center gap-2 text-xs text-zinc-300">
          <Avatar user={post.author} size={20} />
          <span className="truncate">{post.author.name}</span>
          <span className="ml-auto shrink-0">♥ {post.likeCount}</span>
        </div>
      </div>
    </button>
  );
}

/**
 * Masonry grid of real media posts. Opening a tile shows the full post (likes, comments, save, share)
 * in an accessible native dialog.
 */
export function MediaGrid({ posts, viewerId }: { posts: FeedPost[]; viewerId: string }) {
  const [open, setOpen] = useState<FeedPost | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const show = (p: FeedPost) => {
    setOpen(p);
    dialog.current?.showModal();
  };
  return (
    <>
      <div className="columns-1 gap-4 sm:columns-2 xl:columns-3">
        {posts.map((p, i) => (
          <Tile key={p.id} post={p} tall={i % 5 === 1} onOpen={() => show(p)} />
        ))}
      </div>
      <dialog
        ref={dialog}
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-auto w-[min(42rem,calc(100vw-2rem))] bg-transparent p-0 text-zinc-100 backdrop:bg-black/70 backdrop:backdrop-blur-sm open:animate-fade-up"
        aria-label="Post"
      >
        <div className="relative">
          <button
            onClick={() => dialog.current?.close()}
            className="absolute -top-11 right-0 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Close"
          >
            ✕
          </button>
          {open && <PostCard post={open} viewerId={viewerId} />}
        </div>
      </dialog>
    </>
  );
}

/** Horizontal rail of recent PAN 2 clips for the top of the feed. */
export function ClipRail({ posts, viewerId }: { posts: FeedPost[]; viewerId: string }) {
  const [open, setOpen] = useState<FeedPost | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:mx-0 md:px-0">
        {posts.map((p) => (
          <button
            key={p.id}
            onClick={() => { setOpen(p); dialog.current?.showModal(); }}
            className="group relative w-64 shrink-0 snap-start overflow-hidden rounded-2xl border border-white/[0.08] bg-zinc-900 text-left transition hover:border-brand-500/40 sm:w-72"
            aria-label={`Watch clip by ${p.author.name}: ${p.body.slice(0, 80)}`}
          >
            <PreviewVideo src={p.videoUrl!} className="aspect-video w-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-3 pt-8">
              <p className="line-clamp-1 text-[13px] font-medium text-white">{p.body}</p>
              <p className="mt-0.5 text-[11px] text-zinc-300">@{p.author.username} · {timeAgo(p.createdAt)}</p>
            </div>
          </button>
        ))}
      </div>
      <dialog
        ref={dialog}
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-auto w-[min(42rem,calc(100vw-2rem))] bg-transparent p-0 text-zinc-100 backdrop:bg-black/70 backdrop:backdrop-blur-sm"
        aria-label="Clip"
      >
        <div className="relative">
          <button onClick={() => dialog.current?.close()} className="absolute -top-11 right-0 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Close">✕</button>
          {open && <PostCard post={open} viewerId={viewerId} />}
        </div>
      </dialog>
    </>
  );
}

export function CreatorCard({ creator, children }: { creator: { name: string; username: string; avatarUrl: string | null; bio: string | null; postCount?: number }; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Link href={`/u/${creator.username}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar user={creator} size={40} />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-white">{creator.name}</p>
          <p className="truncate text-xs text-zinc-500">{creator.bio || `@${creator.username}`}</p>
        </div>
      </Link>
      {children}
    </div>
  );
}
