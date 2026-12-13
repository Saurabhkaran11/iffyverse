import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, notifications, users } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/safety";

/** Opens one notification: marks it read (only if it's yours) and goes to what it's about. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url));
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.redirect(new URL("/notifications", req.url));
  const [n] = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.id, id), eq(notifications.userId, user.id)))
    .returning();
  if (!n) return NextResponse.redirect(new URL("/notifications", req.url));
  const [actor] = await db.select({ username: users.username }).from(users).where(eq(users.id, n.actorId));
  const to =
    n.type === "message" ? `/messages/${actor.username}` : n.type === "project_member" ? `/work/${n.entityId}` : n.type === "project_invite" ? "/work" : n.type === "follow" ? `/u/${actor.username}` : `/u/${user.username}`;
  return NextResponse.redirect(new URL(to, req.url));
}
