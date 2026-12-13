"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { comments, db, follows, likes, posts, users } from "@/db";
import { requireUser } from "@/lib/auth";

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
  await db.insert(posts).values({ authorId: user.id, ...parsed.data });
  revalidatePath("/", "layout");
  return { ok: true, error: undefined };
}

export async function deletePost(postId: string) {
  const user = await requireUser();
  await db.delete(posts).where(and(eq(posts.id, postId), eq(posts.authorId, user.id)));
  revalidatePath("/", "layout");
}

export async function toggleLike(postId: string) {
  const user = await requireUser();
  const deleted = await db
    .delete(likes)
    .where(and(eq(likes.postId, postId), eq(likes.userId, user.id)))
    .returning();
  if (!deleted.length) await db.insert(likes).values({ postId, userId: user.id }).onConflictDoNothing();
  revalidatePath("/", "layout");
}

export async function addComment(postId: string, formData: FormData) {
  const user = await requireUser();
  const body = String(formData.get("body") ?? "").trim().slice(0, 500);
  if (!body) return;
  await db.insert(comments).values({ postId, authorId: user.id, body });
  revalidatePath("/", "layout");
}

export async function deleteComment(commentId: string) {
  const user = await requireUser();
  await db.delete(comments).where(and(eq(comments.id, commentId), eq(comments.authorId, user.id)));
  revalidatePath("/", "layout");
}

export async function toggleFollow(targetId: string) {
  const user = await requireUser();
  if (targetId === user.id) return;
  const deleted = await db
    .delete(follows)
    .where(and(eq(follows.followerId, user.id), eq(follows.followingId, targetId)))
    .returning();
  if (!deleted.length) {
    await db.insert(follows).values({ followerId: user.id, followingId: targetId }).onConflictDoNothing();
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
  revalidatePath("/", "layout");
  return { ok: true, error: undefined };
}

export async function deleteAccount() {
  const user = await requireUser();
  await db.delete(users).where(eq(users.id, user.id));
  const { destroySession } = await import("@/lib/auth");
  await destroySession();
  redirect("/");
}
