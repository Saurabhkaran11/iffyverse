"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne, or } from "drizzle-orm";
import { z } from "zod";
import { blocks, comments, db, follows, likes, listings, messages, posts, reports, savedPosts, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { isBlockedEither, isUuid, notify, overLimit, track } from "@/lib/safety";

const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || /^https:\/\/\S+$/.test(v), "Image link must start with https://")
  .transform((v) => v || null);

export async function createPost(_: unknown, formData: FormData) {
  const user = await requireUser();
  const parsed = z
    .object({ body: z.string().trim().min(1, "Write something first").max(1000), imageUrl: optionalUrl })
    .safeParse({ body: formData.get("body") ?? "", imageUrl: formData.get("imageUrl") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  if (await overLimit(posts, posts.authorId, posts.createdAt, user.id, 3600_000, 20))
    return { error: "You're posting very fast. Please wait a bit and try again.", ok: false };
  const [p] = await db.insert(posts).values({ authorId: user.id, ...parsed.data }).returning({ id: posts.id });
  track("post_created", user.id, { postId: p.id });
  revalidatePath("/", "layout");
  return { ok: true, error: undefined };
}

export async function deletePost(postId: string) {
  const user = await requireUser();
  if (!isUuid(postId)) return;
  await db.delete(posts).where(and(eq(posts.id, postId), eq(posts.authorId, user.id)));
  revalidatePath("/", "layout");
}

export async function toggleLike(postId: string) {
  const user = await requireUser();
  if (!isUuid(postId)) return;
  const deleted = await db
    .delete(likes)
    .where(and(eq(likes.postId, postId), eq(likes.userId, user.id)))
    .returning();
  if (!deleted.length) {
    const [post] = await db.select({ authorId: posts.authorId }).from(posts).where(eq(posts.id, postId));
    if (!post) return;
    await db.insert(likes).values({ postId, userId: user.id }).onConflictDoNothing();
    await notify(post.authorId, user.id, "like", postId);
  }
  revalidatePath("/", "layout");
}

export async function addComment(postId: string, formData: FormData) {
  const user = await requireUser();
  if (!isUuid(postId)) return;
  const body = String(formData.get("body") ?? "").trim().slice(0, 500);
  if (!body) return;
  if (await overLimit(comments, comments.authorId, comments.createdAt, user.id, 3600_000, 60)) return;
  const [post] = await db.select({ authorId: posts.authorId }).from(posts).where(eq(posts.id, postId));
  if (!post || (await isBlockedEither(user.id, post.authorId))) return;
  await db.insert(comments).values({ postId, authorId: user.id, body });
  await notify(post.authorId, user.id, "comment", postId);
  revalidatePath("/", "layout");
}

export async function deleteComment(commentId: string) {
  const user = await requireUser();
  if (!isUuid(commentId)) return;
  await db.delete(comments).where(and(eq(comments.id, commentId), eq(comments.authorId, user.id)));
  revalidatePath("/", "layout");
}

export async function toggleFollow(targetId: string) {
  const user = await requireUser();
  if (!isUuid(targetId) || targetId === user.id) return;
  const deleted = await db
    .delete(follows)
    .where(and(eq(follows.followerId, user.id), eq(follows.followingId, targetId)))
    .returning();
  if (!deleted.length) {
    if (await isBlockedEither(user.id, targetId)) return;
    const inserted = await db.insert(follows).values({ followerId: user.id, followingId: targetId }).onConflictDoNothing().returning();
    if (inserted.length) {
      await notify(targetId, user.id, "follow");
      track("user_followed", user.id);
    }
  }
  revalidatePath("/", "layout");
}

export async function updateProfile(_: unknown, formData: FormData) {
  const user = await requireUser();
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Enter your name").max(60),
      username: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9_]{3,20}$/, "Username: 3–20 letters, numbers or underscores"),
      bio: z.string().trim().max(280, "Bio is limited to 280 characters"),
      avatarUrl: optionalUrl,
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };

  const taken = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.username, parsed.data.username), ne(users.id, user.id)))
    .limit(1);
  if (taken.length) return { error: "That username is taken", ok: false };

  await db.update(users).set(parsed.data).where(eq(users.id, user.id));
  if (parsed.data.bio || parsed.data.avatarUrl) track("profile_completed", user.id);
  revalidatePath("/", "layout");
  return { ok: true, error: undefined };
}

export async function deleteAccount() {
  const user = await requireUser();
  console.log(JSON.stringify({ audit: "account_deleted", userId: user.id, at: new Date().toISOString() }));
  await db.delete(users).where(eq(users.id, user.id));
  const { destroySession } = await import("@/lib/auth");
  await destroySession();
  redirect("/");
}

/** Block or unblock a user. Blocking also removes follows in both directions. */
export async function toggleBlock(targetId: string) {
  const user = await requireUser();
  if (!isUuid(targetId) || targetId === user.id) return { blocked: false };
  const removed = await db
    .delete(blocks)
    .where(and(eq(blocks.blockerId, user.id), eq(blocks.blockedId, targetId)))
    .returning();
  if (removed.length) {
    revalidatePath("/", "layout");
    return { blocked: false };
  }
  await db.insert(blocks).values({ blockerId: user.id, blockedId: targetId }).onConflictDoNothing();
  await db
    .delete(follows)
    .where(or(and(eq(follows.followerId, user.id), eq(follows.followingId, targetId)), and(eq(follows.followerId, targetId), eq(follows.followingId, user.id))));
  revalidatePath("/", "layout");
  return { blocked: true };
}

const REPORT_TARGETS = ["post", "comment", "message", "listing", "user", "simulation"] as const;

/** Files a report for moderators. One report per user per item; the target must exist (and a message must be yours). */
export async function report(targetType: (typeof REPORT_TARGETS)[number], targetId: string, reason: string) {
  const user = await requireUser();
  if (!REPORT_TARGETS.includes(targetType) || !isUuid(targetId)) return { error: "Invalid report." };
  const why = String(reason ?? "").trim().slice(0, 500);
  if (why.length < 3) return { error: "Tell us briefly what's wrong." };
  const exists = await (async () => {
    switch (targetType) {
      case "post":
        return (await db.select({ id: posts.id }).from(posts).where(eq(posts.id, targetId))).length > 0;
      case "comment":
        return (await db.select({ id: comments.id }).from(comments).where(eq(comments.id, targetId))).length > 0;
      case "listing":
        return (await db.select({ id: listings.id }).from(listings).where(eq(listings.id, targetId))).length > 0;
      case "user":
        return (await db.select({ id: users.id }).from(users).where(eq(users.id, targetId))).length > 0;
      case "message":
        // Only a participant can report a message (keeps private conversations private).
        return (
          (
            await db
              .select({ id: messages.id })
              .from(messages)
              .where(and(eq(messages.id, targetId), or(eq(messages.recipientId, user.id), eq(messages.senderId, user.id))))
          ).length > 0
        );
      default:
        return true;
    }
  })();
  if (!exists) return { error: "That item no longer exists." };
  await db.insert(reports).values({ reporterId: user.id, targetType, targetId, reason: why }).onConflictDoNothing();
  console.log(JSON.stringify({ audit: "report_filed", userId: user.id, targetType, targetId, at: new Date().toISOString() }));
  return { ok: true };
}

/** Privacy: share (or hide) "Online" / "Last seen". Hiding it also hides others' status from you (reciprocal). */
export async function setShowPresence(show: boolean) {
  const user = await requireUser();
  await db.update(users).set({ showPresence: !!show }).where(eq(users.id, user.id));
  revalidatePath("/settings");
}

export async function editPost(postId: string, body: string) {
  const user = await requireUser();
  if (!isUuid(postId)) return { error: "Invalid post." };
  const text = String(body ?? "").trim();
  if (!text) return { error: "Write something first" };
  if (text.length > 1000) return { error: "Posts are limited to 1000 characters" };
  const updated = await db
    .update(posts)
    .set({ body: text, editedAt: new Date() })
    .where(and(eq(posts.id, postId), eq(posts.authorId, user.id)))
    .returning({ id: posts.id });
  if (!updated.length) return { error: "You can only edit your own posts." };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function toggleSave(postId: string) {
  const user = await requireUser();
  if (!isUuid(postId)) return;
  const removed = await db.delete(savedPosts).where(and(eq(savedPosts.userId, user.id), eq(savedPosts.postId, postId))).returning();
  if (!removed.length) await db.insert(savedPosts).values({ userId: user.id, postId }).onConflictDoNothing();
  revalidatePath("/", "layout");
}
