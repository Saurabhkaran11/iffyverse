import { and, eq, isNull, lt, or } from "drizzle-orm";
import { db, users } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { getBadges } from "@/lib/badges";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Please log in again." }, { status: 401 });
  // Presence heartbeat (this endpoint is polled while any page is open); written at most once a minute.
  await db
    .update(users)
    .set({ lastSeenAt: new Date() })
    .where(and(eq(users.id, user.id), or(isNull(users.lastSeenAt), lt(users.lastSeenAt, new Date(Date.now() - 60_000)))));
  return Response.json(await getBadges(user.id), { headers: { "Cache-Control": "private, no-store" } });
}
