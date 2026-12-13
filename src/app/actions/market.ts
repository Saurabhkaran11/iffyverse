"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, listingFavorites, listings, messages, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { LISTING_CATEGORIES } from "@/lib/utils";
import { isBlockedEither, isUuid, notify, overLimit, track } from "@/lib/safety";

const listingSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(100),
  description: z.string().trim().min(10, "Describe your item in at least 10 characters").max(3000),
  price: z.coerce.number().min(0, "Price can't be negative").max(1_000_000, "Price is too high"),
  category: z.enum(LISTING_CATEGORIES),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || /^https:\/\/\S+$/.test(v), "Image link must start with https://")
    .transform((v) => v || null),
});

export async function createListing(_: unknown, formData: FormData) {
  const user = await requireUser();
  const parsed = listingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { price, ...rest } = parsed.data;
  const [l] = await db
    .insert(listings)
    .values({ ...rest, priceCents: Math.round(price * 100), sellerId: user.id })
    .returning({ id: listings.id });
  track("listing_created", user.id);
  revalidatePath("/market");
  redirect(`/market/${l.id}`);
}

export async function setListingStatus(id: string, status: "active" | "sold") {
  const user = await requireUser();
  if (!isUuid(id) || !["active", "sold"].includes(status)) return;
  await db.update(listings).set({ status }).where(and(eq(listings.id, id), eq(listings.sellerId, user.id)));
  revalidatePath("/market", "layout");
}

export async function deleteListing(id: string) {
  const user = await requireUser();
  if (!isUuid(id)) return;
  await db.delete(listings).where(and(eq(listings.id, id), eq(listings.sellerId, user.id)));
  revalidatePath("/market", "layout");
  redirect("/market");
}

export async function sendMessage(recipientUsername: string, listingId: string | null, formData: FormData) {
  const user = await requireUser();
  const body = String(formData.get("body") ?? "").trim().slice(0, 2000);
  if (!body) return;
  const [recipient] = await db.select({ id: users.id }).from(users).where(eq(users.username, recipientUsername));
  if (!recipient || recipient.id === user.id) return;
  if (listingId && !isUuid(listingId)) return;
  if (await isBlockedEither(user.id, recipient.id)) return;
  if (await overLimit(messages, messages.senderId, messages.createdAt, user.id, 60_000, 30)) return;
  await db.insert(messages).values({ senderId: user.id, recipientId: recipient.id, listingId, body });
  await notify(recipient.id, user.id, "message");
  track("message_sent", user.id, { via: "listing" });
  revalidatePath("/messages", "layout");
  if (listingId) redirect(`/messages/${recipientUsername}`);
}

export async function updateListing(id: string, _: unknown, formData: FormData) {
  const user = await requireUser();
  if (!isUuid(id)) return { error: "Listing not found." };
  const parsed = listingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { price, ...rest } = parsed.data;
  const updated = await db
    .update(listings)
    .set({ ...rest, priceCents: Math.round(price * 100) })
    .where(and(eq(listings.id, id), eq(listings.sellerId, user.id)))
    .returning({ id: listings.id });
  if (!updated.length) return { error: "You can only edit your own listings." };
  revalidatePath("/market", "layout");
  redirect(`/market/${id}`);
}

export async function toggleFavorite(listingId: string) {
  const user = await requireUser();
  if (!isUuid(listingId)) return;
  const removed = await db
    .delete(listingFavorites)
    .where(and(eq(listingFavorites.userId, user.id), eq(listingFavorites.listingId, listingId)))
    .returning();
  if (!removed.length) await db.insert(listingFavorites).values({ userId: user.id, listingId }).onConflictDoNothing();
  revalidatePath("/market", "layout");
}
