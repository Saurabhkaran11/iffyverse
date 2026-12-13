import { eq } from "drizzle-orm";
import { db, typing, users } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { isBlockedEither } from "@/lib/safety";

/** "I'm typing" heartbeat. The client sends it at most every 3 s while the user types. */
export async function POST(_: Request, { params }: { params: Promise<{ username: string }> }) {
  const me = await getCurrentUser();
  if (!me) return new Response(null, { status: 401 });
  const [other] = await db.select({ id: users.id }).from(users).where(eq(users.username, (await params).username.toLowerCase()));
  if (!other || other.id === me.id || (await isBlockedEither(me.id, other.id))) return new Response(null, { status: 204 });
  await db
    .insert(typing)
    .values({ userId: me.id, peerId: other.id, at: new Date() })
    .onConflictDoUpdate({ target: [typing.userId, typing.peerId], set: { at: new Date() } });
  return new Response(null, { status: 204 });
}
