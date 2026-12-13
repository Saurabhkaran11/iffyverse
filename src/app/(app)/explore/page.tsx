import Link from "next/link";
import { and, desc, ilike, ne, or, sql } from "drizzle-orm";
import { db, follows, posts, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { getPosts, mediaPostsFilter, suggestedCreators } from "@/lib/queries";
import { PostCard } from "@/components/post-card";
import { CreatorCard, MediaGrid } from "@/components/discover";
import { FollowButton } from "@/components/follow-button";
import { Avatar, EmptyState } from "@/components/ui";
import { cn } from "@/lib/utils";

export const metadata = { title: "Explore" };

const TYPES = [
  { id: "all", label: "All" },
  { id: "video", label: "▶ PAN 2 clips" },
  { id: "image", label: "Photos" },
  { id: "creators", label: "Creators" },
] as const;

export default async function ExplorePage({ searchParams }: PageProps<"/explore">) {
  const user = await requireUser();
  const sp = await searchParams;
  const query = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const type = (TYPES.find((t) => t.id === sp.type)?.id ?? "all") as (typeof TYPES)[number]["id"];
  const like = `%${query.replace(/[%_]/g, "")}%`;

  const showPeople = !!query || type === "creators";
  const people = showPeople
    ? await db
        .select({
          id: users.id,
          name: users.name,
          username: users.username,
          avatarUrl: users.avatarUrl,
          bio: users.bio,
          following: sql<boolean>`exists(select 1 from ${follows} where ${follows.followerId} = ${user.id} and ${follows.followingId} = ${users.id})`,
        })
        .from(users)
        .where(and(ne(users.id, user.id), sql`${users.suspendedAt} is null`, query ? or(ilike(users.name, like), ilike(users.username, like), ilike(users.bio, like)) : undefined))
        .orderBy(desc(users.createdAt))
        .limit(40)
    : [];
  const featured = showPeople ? [] : await suggestedCreators(user.id, 8);
  const media = type === "creators" ? [] : await getPosts(user.id, and(mediaPostsFilter(type === "all" ? "all" : type), query ? ilike(posts.body, like) : undefined), 30);
  const textPosts = type === "all" ? await getPosts(user.id, and(sql`${posts.videoUrl} is null and ${posts.imageUrl} is null`, query ? ilike(posts.body, like) : undefined), 10) : [];

  const href = (t: string) => `/explore?${new URLSearchParams({ ...(query && { q: query }), ...(t !== "all" && { type: t }) })}`;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <section className="hero">
        <p className="eyebrow text-brand-200">Explore</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white md:text-4xl">Discover other possibilities</h1>
        <p className="mt-2 max-w-lg text-[15px] text-zinc-300">Simulations, photos and the creators behind them.</p>
        <form className="mt-6 flex max-w-xl gap-2" role="search">
          {type !== "all" && <input type="hidden" name="type" value={type} />}
          <label htmlFor="explore-q" className="sr-only">Search creators and posts</label>
          <input id="explore-q" name="q" defaultValue={query} className="input bg-zinc-950/50" placeholder="Search creators, clips and posts" />
          <button className="btn-primary">Search</button>
        </form>
      </section>

      <nav aria-label="Filter" className="-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        {TYPES.map((t) => (
          <Link key={t.id} href={href(t.id)} aria-current={type === t.id ? "page" : undefined} className={cn(type === t.id ? "chip-active" : "chip", "shrink-0")}>
            {t.label}
          </Link>
        ))}
      </nav>

      {featured.length > 0 && (
        <section aria-labelledby="featured" className="space-y-3">
          <h2 id="featured" className="eyebrow">Featured creators</h2>
          <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0">
            {featured.map((c) => (
              <div key={c.id} className="card w-56 shrink-0 snap-start text-center">
                <Link href={`/u/${c.username}`} className="flex flex-col items-center">
                  <Avatar user={c} size={56} />
                  <p className="mt-3 truncate text-sm font-semibold text-white">{c.name}</p>
                  <p className="truncate text-xs text-zinc-500">@{c.username}</p>
                  <p className="mt-2 line-clamp-2 h-8 text-xs text-zinc-400">{c.bio || (c.postCount ? `${c.postCount} post${c.postCount === 1 ? "" : "s"}` : "New creator")}</p>
                </Link>
                <div className="mt-3"><FollowButton targetId={c.id} following={false} compact /></div>
              </div>
            ))}
          </div>
        </section>
      )}

      {showPeople && (
        <section aria-labelledby="people" className="space-y-3">
          <h2 id="people" className="eyebrow">{query ? `Creators matching “${query}”` : "All creators"}</h2>
          {people.length === 0 ? (
            <p className="text-sm text-zinc-400">No creators found.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {people.map((p) => (
                <div key={p.id} className="card">
                  <CreatorCard creator={p}>
                    <FollowButton targetId={p.id} following={p.following} compact />
                  </CreatorCard>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {type !== "creators" && (
        <section aria-labelledby="media" className="space-y-3">
          <h2 id="media" className="eyebrow">{type === "video" ? "PAN 2 simulations" : type === "image" ? "Photos" : "Trending visuals"}</h2>
          {media.length === 0 ? (
            <EmptyState
              icon="▶"
              title={query ? "Nothing matches that search" : "No clips shared yet"}
              body="Simulations shared from Studio and photo posts appear here."
              href="/studio"
              cta="Create a simulation"
            />
          ) : (
            <MediaGrid posts={media} viewerId={user.id} />
          )}
        </section>
      )}

      {textPosts.length > 0 && (
        <section aria-labelledby="conversations" className="mx-auto max-w-2xl space-y-4">
          <h2 id="conversations" className="eyebrow">Latest conversations</h2>
          {textPosts.map((p) => <PostCard key={p.id} post={p} viewerId={user.id} />)}
        </section>
      )}
    </div>
  );
}
