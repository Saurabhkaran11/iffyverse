import "server-only";
import { and, desc, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { comments, db, follows, likes, posts, users } from "@/db";

export type FeedPost = Awaited<ReturnType<typeof getPosts>>[number];

export async function getPosts(viewerId: string, where?: SQL, limit = 50) {
  const rows = await db
    .select({
      id: posts.id,
      body: posts.body,
      imageUrl: posts.imageUrl,
      videoUrl: posts.videoUrl,
      createdAt: posts.createdAt,
      author: { id: users.id, name: users.name, username: users.username, avatarUrl: users.avatarUrl },
      likeCount: sql<number>`(select count(*)::int from ${likes} where ${likes.postId} = ${posts.id})`,
      liked: sql<boolean>`exists(select 1 from ${likes} where ${likes.postId} = ${posts.id} and ${likes.userId} = ${viewerId})`,
    })
    .from(posts)
    .innerJoin(users, eq(users.id, posts.authorId))
    .where(where)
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
