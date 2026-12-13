import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, isNotNull, isNull, max, or } from "drizzle-orm";
import { db, listings, messages, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { isBlockedEither } from "@/lib/safety";
import { Avatar } from "@/components/ui";
import { ChatThread } from "@/components/chat-thread";

export async function generateMetadata({ params }: PageProps<"/messages/[username]">) {
  const { username } = await params;
  return { title: `Chat with @${username}` };
}

const PAGE = 50;

export default async function ConversationPage({ params }: PageProps<"/messages/[username]">) {
  const user = await requireUser();
  const { username } = await params;
  const [other] = await db
    .select({ id: users.id, name: users.name, username: users.username, avatarUrl: users.avatarUrl })
    .from(users)
    .where(eq(users.username, username.toLowerCase()));
  if (!other || other.id === user.id) notFound();

  await db
    .update(messages)
    .set({ readAt: new Date() })
    .where(and(eq(messages.senderId, other.id), eq(messages.recipientId, user.id), isNull(messages.readAt)));

  const pair = or(
    and(eq(messages.senderId, user.id), eq(messages.recipientId, other.id)),
    and(eq(messages.senderId, other.id), eq(messages.recipientId, user.id)),
  );
  const [rows, [{ seenAt }], blocked] = await Promise.all([
    db
      .select({
        id: messages.id,
        senderId: messages.senderId,
        body: messages.body,
        createdAt: messages.createdAt,
        clientId: messages.clientId,
        listingId: messages.listingId,
        listingTitle: listings.title,
      })
      .from(messages)
      .leftJoin(listings, eq(listings.id, messages.listingId))
      .where(pair)
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(PAGE),
    db
      .select({ seenAt: max(messages.createdAt) })
      .from(messages)
      .where(and(eq(messages.senderId, user.id), eq(messages.recipientId, other.id), isNotNull(messages.readAt))),
    isBlockedEither(user.id, other.id),
  ]);
  const initial = rows.reverse().map((m) => ({ ...m, createdAt: m.createdAt.toISOString() }));

  return (
    <div className="mx-auto flex h-[calc(100dvh-10rem)] max-w-2xl flex-col md:h-[calc(100dvh-5rem)]">
      <div className="mb-3 flex items-center gap-3">
        <Link href="/messages" className="text-sm text-zinc-500 hover:underline" aria-label="Back to messages">←</Link>
        <Link href={`/u/${other.username}`} className="flex items-center gap-3">
          <Avatar user={other} size={36} />
          <div>
            <p className="font-semibold leading-tight">{other.name}</p>
            <p className="text-xs text-zinc-500">@{other.username}</p>
          </div>
        </Link>
      </div>
      <ChatThread
        username={other.username}
        meId={user.id}
        otherName={other.name}
        initial={initial}
        initialSeenAt={seenAt ? new Date(seenAt).toISOString() : null}
        initialHasMore={rows.length === PAGE}
        initialBlocked={blocked}
      />
    </div>
  );
}
