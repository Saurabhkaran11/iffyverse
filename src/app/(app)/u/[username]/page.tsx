import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { blocks, db, posts, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { getPosts, getProfileStats, isFollowing, mediaPostsFilter } from "@/lib/queries";
import { PostCard } from "@/components/post-card";
import { MediaGrid } from "@/components/discover";
import { FollowButton } from "@/components/follow-button";
import { Avatar, EmptyState } from "@/components/ui";
import { BlockButton, ReportButton } from "@/components/safety";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/u/[username]">) {
  const { username } = await params;
  return { title: `@${username}` };
}

const COVER =
  "radial-gradient(40rem 16rem at 10% 0%, rgb(124 58 237 / 0.7), transparent 60%), radial-gradient(30rem 14rem at 90% 100%, rgb(34 211 238 / 0.35), transparent 60%), radial-gradient(20rem 10rem at 60% 40%, rgb(244 114 182 / 0.2), transparent 60%), #0d0e24";

export default async function ProfilePage({ params, searchParams }: PageProps<"/u/[username]">) {
  const viewer = await requireUser();
  const { username } = await params;
  const tab = (await searchParams).tab === "clips" ? "clips" : "posts";
  const [profile] = await db.select().from(users).where(eq(users.username, username.toLowerCase())).limit(1);
  if (!profile) notFound();

  const [stats, following, userPosts, mediaPosts, blockedRows] = await Promise.all([
    getProfileStats(profile.id),
    isFollowing(viewer.id, profile.id),
    tab === "posts" ? getPosts(viewer.id, eq(posts.authorId, profile.id)) : Promise.resolve([]),
    getPosts(viewer.id, and(eq(posts.authorId, profile.id), mediaPostsFilter("all")), 30),
    db.select({ x: blocks.blockerId }).from(blocks).where(and(eq(blocks.blockerId, viewer.id), eq(blocks.blockedId, profile.id))),
  ]);
  const iBlocked = blockedRows.length > 0;
  const isMe = viewer.id === profile.id;
  const coverMedia = mediaPosts.find((p) => p.imageUrl)?.imageUrl;
  const joined = new Date(profile.createdAt).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="card overflow-hidden p-0">
        <div className="relative h-36 md:h-52" style={{ background: COVER }}>
          {coverMedia && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverMedia} alt="" className="h-full w-full object-cover opacity-60" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-zinc-900/20 to-transparent" />
        </div>
        <div className="relative px-5 pb-6 md:px-8">
          <div className="-mt-12 flex flex-wrap items-end justify-between gap-3 md:-mt-14">
            <div className="rounded-full p-1 ring-1 ring-white/10" style={{ background: "linear-gradient(135deg,#a78bfa,#22d3ee)" }}>
              <div className="rounded-full bg-zinc-900 p-0.5">
                <Avatar user={profile} size={96} />
              </div>
            </div>
            <div className="flex items-center gap-2">
              {isMe ? (
                <Link href="/settings" className="btn-secondary">Edit profile</Link>
              ) : (
                <>
                  <Link href={`/messages/${profile.username}`} className="btn-secondary">Message</Link>
                  <FollowButton targetId={profile.id} following={following} />
                  <details className="relative">
                    <summary className="btn-ghost h-10 w-10 cursor-pointer list-none p-0 [&::-webkit-details-marker]:hidden" aria-label="More actions">⋯</summary>
                    <div className="absolute right-0 z-20 mt-1 min-w-48 space-y-1 rounded-xl border border-white/10 bg-zinc-900 p-3 shadow-[var(--shadow-raised)]">
                      <BlockButton targetId={profile.id} name={profile.name} blocked={iBlocked} />
                      <ReportButton type="user" id={profile.id} />
                    </div>
                  </details>
                </>
              )}
            </div>
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white md:text-3xl">{profile.name}</h1>
          <p className="text-sm text-zinc-400">@{profile.username} · Joined {joined}</p>
          {profile.bio && <p className="mt-3 max-w-xl whitespace-pre-wrap text-[15px] text-zinc-200">{profile.bio}</p>}
          <dl className="mt-5 flex gap-6">
            {[
              ["Posts", stats.posts],
              ["Followers", stats.followers],
              ["Following", stats.following],
            ].map(([label, n]) => (
              <div key={label}>
                <dt className="text-xs text-zinc-500">{label}</dt>
                <dd className="text-lg font-semibold text-white">{n}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <nav aria-label="Profile sections" className="flex gap-2 border-b border-white/[0.06] pb-3">
        {(["posts", "clips"] as const).map((t) => (
          <Link key={t} href={t === "posts" ? `/u/${profile.username}` : `/u/${profile.username}?tab=clips`} aria-current={tab === t ? "page" : undefined} className={cn(tab === t ? "chip-active" : "chip")}>
            {t === "posts" ? "Posts" : `Clips & photos (${mediaPosts.length})`}
          </Link>
        ))}
      </nav>

      {tab === "clips" ? (
        mediaPosts.length === 0 ? (
          <EmptyState icon="▶" title="No clips or photos yet" body={isMe ? "Share a simulation from Studio and it shows up here." : `${profile.name} hasn't shared any yet.`} href={isMe ? "/studio" : undefined} cta="Open Studio" />
        ) : (
          <MediaGrid posts={mediaPosts} viewerId={viewer.id} />
        )
      ) : userPosts.length === 0 ? (
        <EmptyState title="No posts yet" body={isMe ? "Share your first post from the feed." : `${profile.name} hasn't posted yet.`} />
      ) : (
        <div className="mx-auto max-w-2xl space-y-4">
          {userPosts.map((p) => <PostCard key={p.id} post={p} viewerId={viewer.id} />)}
        </div>
      )}
    </div>
  );
}
