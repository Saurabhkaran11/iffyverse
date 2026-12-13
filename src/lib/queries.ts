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

/** People the viewer doesn't follow yet (and hasn't blocked either way), most active first. Real accounts only. */
export async function suggestedCreators(viewerId: string, limit = 5) {
  return db
    .select({
      id: users.id,
      name: users.name,
      username: users.username,
      avatarUrl: users.avatarUrl,
      bio: users.bio,
      // Table-qualified on purpose: single-table selects render bare column names, and a bare "id"
      // inside a subquery binds to the subquery's own table.
      postCount: sql<number>`(select count(*)::int from posts p where p.author_id = "users"."id")`,
    })
    .from(users)
    .where(
      and(
        sql`"users"."id" <> ${viewerId}`,
        sql`${users.suspendedAt} is null`,
        sql`not exists (select 1 from follows f where f.follower_id = ${viewerId} and f.following_id = "users"."id")`,
        sql`not exists (select 1 from blocks b where (b.blocker_id = ${viewerId} and b.blocked_id = "users"."id") or (b.blocker_id = "users"."id" and b.blocked_id = ${viewerId}))`,
      ),
    )
    .orderBy(sql`6 desc`, desc(users.createdAt)) // 6 = postCount
    .limit(limit);
}

/** Posts that carry a PAN 2 clip or a photo — for discovery rails and the Explore grid. */
export function mediaPostsFilter(kind: "all" | "video" | "image" = "all") {
  if (kind === "video") return sql`${posts.videoUrl} is not null`;
  if (kind === "image") return sql`${posts.imageUrl} is not null and ${posts.videoUrl} is null`;
  return sql`(${posts.videoUrl} is not null or ${posts.imageUrl} is not null)`;
}
