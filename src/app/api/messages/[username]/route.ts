import { and, asc, desc, eq, gte, isNotNull, isNull, lt, max, or } from "drizzle-orm";
import { z } from "zod";
import { db, listings, messages, users } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { isBlockedEither, notify, overLimit, track } from "@/lib/safety";

const PAGE = 50;

async function participants(username: string) {
  const me = await getCurrentUser();
  if (!me) return { error: Response.json({ error: "Please log in again." }, { status: 401 }) };
  const [other] = await db.select({ id: users.id }).from(users).where(eq(users.username, username.toLowerCase()));
  if (!other || other.id === me.id) return { error: Response.json({ error: "Conversation not found." }, { status: 404 }) };
  return { me, other };
}

function between(a: string, b: string) {
  return or(and(eq(messages.senderId, a), eq(messages.recipientId, b)), and(eq(messages.senderId, b), eq(messages.recipientId, a)));
}

const columns = {
  id: messages.id,
  senderId: messages.senderId,
  body: messages.body,
  createdAt: messages.createdAt,
  clientId: messages.clientId,
  listingId: messages.listingId,
  listingTitle: listings.title,
};

/**
 * GET ?after=<iso>  → messages at or after the cursor (client de-duplicates by id), newest state.
 * GET ?before=<iso> → one page of older history.
 * Opening the conversation marks the other person's messages as read.
 */
export async function GET(req: Request, { params }: { params: Promise<{ username: string }> }) {
  const p = await participants((await params).username);
  if ("error" in p) return p.error;
  const { me, other } = p;
  const url = new URL(req.url);
  const after = url.searchParams.get("after");
  const before = url.searchParams.get("before");
  const cursor = (v: string | null) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v) : null);

  await db
    .update(messages)
    .set({ readAt: new Date() })
    .where(and(eq(messages.senderId, other.id), eq(messages.recipientId, me.id), isNull(messages.readAt)));

  let rows;
  if (cursor(after)) {
    rows = await db
      .select(columns)
      .from(messages)
      .leftJoin(listings, eq(listings.id, messages.listingId))
      .where(and(between(me.id, other.id), gte(messages.createdAt, cursor(after)!)))
      .orderBy(asc(messages.createdAt), asc(messages.id))
      .limit(200);
  } else {
    rows = (
      await db
        .select(columns)
        .from(messages)
        .leftJoin(listings, eq(listings.id, messages.listingId))
        .where(and(between(me.id, other.id), cursor(before) ? lt(messages.createdAt, cursor(before)!) : undefined))
        .orderBy(desc(messages.createdAt), desc(messages.id))
        .limit(PAGE)
    ).reverse();
  }

  // Read receipt: the newest of my messages that the other person has read.
  const [{ seenAt }] = await db
    .select({ seenAt: max(messages.createdAt) })
    .from(messages)
    .where(and(eq(messages.senderId, me.id), eq(messages.recipientId, other.id), isNotNull(messages.readAt)));

  return Response.json(
    { messages: rows, seenAt: seenAt ? new Date(seenAt).toISOString() : null, hasMore: !cursor(after) && rows.length === PAGE, blocked: await isBlockedEither(me.id, other.id) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

const sendSchema = z.object({
  body: z.string().trim().min(1, "Write a message first").max(2000, "Messages are limited to 2000 characters"),
  clientId: z.string().uuid(),
});

/** Sends a message. Idempotent per clientId, so a retried send never creates a duplicate. */
export async function POST(req: Request, { params }: { params: Promise<{ username: string }> }) {
  const p = await participants((await params).username);
  if ("error" in p) return p.error;
  const { me, other } = p;
  const parsed = sendSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid message." }, { status: 400 });
  const { body, clientId } = parsed.data;

  const [existing] = await db
    .select(columns)
    .from(messages)
    .leftJoin(listings, eq(listings.id, messages.listingId))
    .where(and(eq(messages.senderId, me.id), eq(messages.clientId, clientId)));
  if (existing) return Response.json({ message: existing });

  if (await isBlockedEither(me.id, other.id)) return Response.json({ error: "You can't message this person." }, { status: 403 });
  if (await overLimit(messages, messages.senderId, messages.createdAt, me.id, 60_000, 30))
    return Response.json({ error: "You're sending messages too fast. Wait a moment." }, { status: 429 });

  const first = !(await db.select({ id: messages.id }).from(messages).where(between(me.id, other.id)).limit(1)).length;
  const [row] = await db
    .insert(messages)
    .values({ senderId: me.id, recipientId: other.id, body, clientId })
    .onConflictDoNothing()
    .returning({ id: messages.id, senderId: messages.senderId, body: messages.body, createdAt: messages.createdAt, clientId: messages.clientId, listingId: messages.listingId });
  if (!row) {
    // Lost a race with an identical retry: return the stored copy.
    const [dupe] = await db.select(columns).from(messages).leftJoin(listings, eq(listings.id, messages.listingId)).where(and(eq(messages.senderId, me.id), eq(messages.clientId, clientId)));
    return Response.json({ message: dupe });
  }
  await notify(other.id, me.id, "message");
  track(first ? "conversation_started" : "message_sent", me.id);
  return Response.json({ message: { ...row, listingTitle: null } }, { status: 201 });
}
