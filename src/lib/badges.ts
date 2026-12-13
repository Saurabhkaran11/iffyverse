import "server-only";
import { and, count, eq, isNull } from "drizzle-orm";
import { db, messages, notifications } from "@/db";

/** Unread counts for the nav: direct messages and notifications (each user only ever sees their own). */
export async function getBadges(userId: string) {
  const [[m], [n]] = await Promise.all([
    db.select({ v: count() }).from(messages).where(and(eq(messages.recipientId, userId), isNull(messages.readAt))),
    db.select({ v: count() }).from(notifications).where(and(eq(notifications.userId, userId), isNull(notifications.readAt))),
  ]);
  return { messages: m.v, notifications: n.v };
}
