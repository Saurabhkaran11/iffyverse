import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, notifications, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { markAllRead } from "@/app/actions/notifications";
import { Avatar, EmptyState, PageHeader } from "@/components/ui";
import { cn, timeAgo } from "@/lib/utils";

export const metadata = { title: "Notifications" };

const TEXT = {
  follow: "started following you",
  like: "liked your post",
  comment: "commented on your post",
  message: "sent you a message",
  project_member: "joined your project",
  project_invite: "invited you to a project",
} as const;

export default async function NotificationsPage() {
  const user = await requireUser();
  const rows = await db
    .select({
      id: notifications.id,
      type: notifications.type,
      entityId: notifications.entityId,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
      actor: { name: users.name, username: users.username, avatarUrl: users.avatarUrl },
    })
    .from(notifications)
    .innerJoin(users, eq(users.id, notifications.actorId))
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(100);
  const unread = rows.some((r) => !r.readAt);


  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-start justify-between gap-3">
        <PageHeader title="Notifications" subtitle="Follows, likes, comments, messages and project invitations." />
        {unread && (
          <form action={markAllRead}>
            <button className="btn-secondary text-sm">Mark all as read</button>
          </form>
        )}
      </div>
      {rows.length === 0 ? (
        <EmptyState title="You're all caught up" body="When people follow you, like or comment on your posts, or message you, it shows up here." />
      ) : (
        <ul className="card divide-y divide-zinc-100 p-0 dark:divide-zinc-800">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/notifications/${r.id}`} prefetch={false} className={cn("flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/50", !r.readAt && "bg-brand-50/60 dark:bg-brand-700/10")}>
                <Avatar user={r.actor} size={36} />
                <p className="flex-1 text-sm">
                  <b>{r.actor.name}</b> {TEXT[r.type]}
                  <span className="block text-xs text-zinc-500">{timeAgo(r.createdAt)}</span>
                </p>
                {!r.readAt && <span className="h-2 w-2 rounded-full bg-brand-600" aria-label="Unread" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
