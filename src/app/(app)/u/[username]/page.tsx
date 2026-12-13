import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { blocks, db, posts, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { getPosts, getProfileStats, isFollowing } from "@/lib/queries";
import { PostCard } from "@/components/post-card";
import { FollowButton } from "@/components/follow-button";
import { Avatar, EmptyState } from "@/components/ui";
import { BlockButton, ReportButton } from "@/components/safety";

export async function generateMetadata({ params }: PageProps<"/u/[username]">) {
  const { username } = await params;
  return { title: `@${username}` };
}

export default async function ProfilePage({ params }: PageProps<"/u/[username]">) {
  const viewer = await requireUser();
  const { username } = await params;
  const [profile] = await db.select().from(users).where(eq(users.username, username.toLowerCase())).limit(1);
  if (!profile) notFound();

  const [stats, following, userPosts, blockedRows] = await Promise.all([
    getProfileStats(profile.id),
    isFollowing(viewer.id, profile.id),
    getPosts(viewer.id, eq(posts.authorId, profile.id)),
    db.select({ x: blocks.blockerId }).from(blocks).where(and(eq(blocks.blockerId, viewer.id), eq(blocks.blockedId, profile.id))),
  ]);
  const iBlocked = blockedRows.length > 0;
  const isMe = viewer.id === profile.id;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="card overflow-hidden p-0">
        <div className="h-28 bg-gradient-to-r from-brand-500 via-fuchsia-500 to-amber-400" />
        <div className="px-5 pb-5">
          <div className="-mt-10 flex items-end justify-between">
            <div className="rounded-full ring-4 ring-white dark:ring-zinc-900">
              <Avatar user={profile} size={80} />
            </div>
            <div className="flex gap-2">
              {isMe ? (
                <Link href="/settings" className="btn-secondary">Edit profile</Link>
              ) : (
                <>
                  <Link href={`/messages/${profile.username}`} className="btn-secondary">Message</Link>
                  <FollowButton targetId={profile.id} following={following} />
                </>
              )}
            </div>
          </div>
          <h1 className="mt-3 text-xl font-bold">{profile.name}</h1>
          <p className="text-sm text-zinc-500">@{profile.username}</p>
          {profile.bio && <p className="mt-2 whitespace-pre-wrap text-sm">{profile.bio}</p>}
          {!isMe && (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <BlockButton targetId={profile.id} name={profile.name} blocked={iBlocked} />
              <ReportButton type="user" id={profile.id} />
            </div>
          )}
          <div className="mt-3 flex gap-5 text-sm">
            <span><b>{stats.posts}</b> <span className="text-zinc-500">posts</span></span>
            <span><b>{stats.followers}</b> <span className="text-zinc-500">followers</span></span>
            <span><b>{stats.following}</b> <span className="text-zinc-500">following</span></span>
          </div>
        </div>
      </div>
      {userPosts.length === 0 ? (
        <EmptyState title="No posts yet" body={isMe ? "Share your first post from the feed." : `${profile.name} hasn't posted yet.`} />
      ) : (
        userPosts.map((p) => <PostCard key={p.id} post={p} viewerId={viewer.id} />)
      )}
    </div>
  );
}
