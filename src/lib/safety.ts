import "server-only";
import { and, count, eq, gt, or, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { blocks, db, notifications } from "@/db";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID.test(v);
}

/** True if either user has blocked the other. */
export async function isBlockedEither(a: string, b: string) {
  const r = await db
    .select({ x: blocks.blockerId })
    .from(blocks)
    .where(or(and(eq(blocks.blockerId, a), eq(blocks.blockedId, b)), and(eq(blocks.blockerId, b), eq(blocks.blockedId, a))))
    .limit(1);
  return r.length > 0;
}

/** Counts a user's rows created in the last `windowMs`; true when `max` is reached. */
export async function overLimit(table: PgTable, userCol: PgColumn, createdCol: PgColumn, userId: string, windowMs: number, max: number, extra?: SQL) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(table)
    .where(and(eq(userCol, userId), gt(createdCol, new Date(Date.now() - windowMs)), extra));
  return n >= max;
}

/**
 * Creates an in-app notification. Never notifies yourself; collapses repeats (same actor, type and entity
 * still unread) so toggling a like or follow doesn't spam the recipient.
 */
export async function notify(userId: string, actorId: string, type: (typeof notifications.$inferInsert)["type"], entityId: string | null = null) {
  if (userId === actorId) return;
  try {
    const dupe = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, userId),
          eq(notifications.actorId, actorId),
          eq(notifications.type, type),
          entityId ? eq(notifications.entityId, entityId) : undefined,
          gt(notifications.createdAt, new Date(Date.now() - 24 * 3600_000)),
        ),
      )
      .limit(1);
    if (dupe.length && type !== "comment") return;
    await db.insert(notifications).values({ userId, actorId, type, entityId });
  } catch (err) {
    console.error("notify", err); // a failed notification must never fail the user's action
  }
}

/** Structured, privacy-conscious product event (no personal data; user id only). */
export function track(event: string, userId: string, props: Record<string, string | number | boolean> = {}) {
  console.log(JSON.stringify({ event, userId, ...props, at: new Date().toISOString() }));
}
