import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, isNull, or } from "drizzle-orm";
import { db, listings, messages, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { Avatar } from "@/components/ui";
import { MessageForm } from "@/components/message-form";
import { AutoRefresh } from "@/components/auto-refresh";
import { cn, timeAgo } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/messages/[username]">) {
  const { username } = await params;
  return { title: `Chat with @${username}` };
}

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

  const thread = await db
    .select({
      id: messages.id,
      senderId: messages.senderId,
      body: messages.body,
      createdAt: messages.createdAt,
      listingId: messages.listingId,
      listingTitle: listings.title,
    })
    .from(messages)
    .leftJoin(listings, eq(listings.id, messages.listingId))
    .where(
      or(
        and(eq(messages.senderId, user.id), eq(messages.recipientId, other.id)),
        and(eq(messages.senderId, other.id), eq(messages.recipientId, user.id)),
      ),
    )
    .orderBy(asc(messages.createdAt))
    .limit(500);

  return (
    <div className="mx-auto flex h-[calc(100dvh-10rem)] max-w-2xl flex-col md:h-[calc(100dvh-5rem)]">
      <AutoRefresh seconds={8} />
      <div className="mb-3 flex items-center gap-3">
        <Link href="/messages" className="text-sm text-zinc-500 hover:underline">←</Link>
        <Link href={`/u/${other.username}`} className="flex items-center gap-3">
          <Avatar user={other} size={36} />
          <div>
            <p className="font-semibold leading-tight">{other.name}</p>
            <p className="text-xs text-zinc-500">@{other.username}</p>
          </div>
        </Link>
      </div>
      <div className="card flex flex-1 flex-col-reverse overflow-y-auto">
        <div className="space-y-2">
          {thread.length === 0 && <p className="py-10 text-center text-sm text-zinc-500">Say hi to {other.name}!</p>}
          {thread.map((m) => {
            const mine = m.senderId === user.id;
            return (
              <div key={m.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
                {m.listingId && m.listingTitle && (
                  <Link href={`/market/${m.listingId}`} className="mb-0.5 text-xs text-brand-600 hover:underline">
                    Re: {m.listingTitle}
                  </Link>
                )}
                <div className={cn("max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm", mine ? "bg-brand-600 text-white" : "bg-zinc-100 dark:bg-zinc-800")}>
                  {m.body}
                </div>
                <span className="mt-0.5 text-[10px] text-zinc-400">{timeAgo(m.createdAt)}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-3">
        <MessageForm username={other.username} />
      </div>
    </div>
  );
}
