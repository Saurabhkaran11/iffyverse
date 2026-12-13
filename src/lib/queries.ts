import "server-only";
import { and, desc, eq, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import { comments, db, follows, likes, posts, savedPosts, users } from "@/db";

export type FeedPost = Awaited<ReturnType<typeof getPosts>>[number];

export const PAGE_SIZE = 20;

/** Posts newest first. Pass `before` (ISO time of the last post shown) for the next page. */
export async function getPosts(viewerId: string, where?: SQL, limit = PAGE_SIZE, before?: string) {
  const beforeDate = before && !Number.isNaN(Date.parse(before)) ? new Date(before) : null;
  const rows = await db
    .select({
      id: posts.id,
      body: posts.body,
      imageUrl: posts.imageUrl,
      videoUrl: posts.videoUrl,
      createdAt: posts.createdAt,
      editedAt: posts.editedAt,
      author: { id: users.id, name: users.name, username: users.username, avatarUrl: users.avatarUrl },
      likeCount: sql<number>`(select count(*)::int from ${likes} where ${likes.postId} = ${posts.id})`,
      liked: sql<boolean>`exists(select 1 from ${likes} where ${likes.postId} = ${posts.id} and ${likes.userId} = ${viewerId})`,
      saved: sql<boolean>`exists(select 1 from ${savedPosts} where ${savedPosts.postId} = ${posts.id} and ${savedPosts.userId} = ${viewerId})`,
    })
    .from(posts)
    .innerJoin(users, eq(users.id, posts.authorId))
    .where(and(where, beforeDate ? lt(posts.createdAt, beforeDate) : undefined))
    .orderBy(desc(posts.createdAt))
    .limit(limit);

  const ids = rows.map((r) => r.id);
  const commentRows = ids.length
    ? await db
        .select({
          id: comments.id,
          postId: comments.postId,
          body: comments.body,
          createdAt: comments.createdAt,
          author: { id: users.id, name: users.name, username: users.username, avatarUrl: users.avatarUrl },
        })
        .from(comments)
        .innerJoin(users, eq(users.id, comments.authorId))
        .where(inArray(comments.postId, ids))
        .orderBy(comments.createdAt)
    : [];

  return rows.map((r) => ({ ...r, comments: commentRows.filter((c) => c.postId === r.id) }));
}

export function homeFeedFilter(viewerId: string) {
  return or(
    eq(posts.authorId, viewerId),
    inArray(
      posts.authorId,
      db.select({ id: follows.followingId }).from(follows).where(eq(follows.followerId, viewerId)),
    ),
  );
}

export async function getProfileStats(userId: string) {
  const [row] = await db
    .select({
      followers: sql<number>`(select count(*)::int from ${follows} where ${follows.followingId} = ${userId})`,
      following: sql<number>`(select count(*)::int from ${follows} where ${follows.followerId} = ${userId})`,
      posts: sql<number>`(select count(*)::int from ${posts} where ${posts.authorId} = ${userId})`,
    })
    .from(users)
    .where(eq(users.id, userId));
  return row;
}

export async function isFollowing(followerId: string, followingId: string) {
  const r = await db
    .select({ x: follows.followerId })
    .from(follows)
    .where(and(eq(follows.followerId, followerId), eq(follows.followingId, followingId)))
    .limit(1);
  return r.length > 0;
}
