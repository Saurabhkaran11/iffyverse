import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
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

const CATEGORIES = {
  all: { label: "All", types: null },
  social: { label: "Social", types: ["follow", "like", "comment"] },
  messages: { label: "Messages", types: ["message"] },
  work: { label: "Work", types: ["project_member", "project_invite"] },
} as const;
type Category = keyof typeof CATEGORIES;

const ICON: Record<keyof typeof TEXT, string> = {
  follow: "＋",
  like: "♥",
  comment: "💬",
  message: "✉",
  project_member: "✓",
  project_invite: "◆",
};

export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  const user = await requireUser();
  const sp = await searchParams;
  const cat: Category = typeof sp.type === "string" && sp.type in CATEGORIES ? (sp.type as Category) : "all";
  const types = CATEGORIES[cat].types;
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
    .where(and(eq(notifications.userId, user.id), types ? inArray(notifications.type, [...types]) : undefined))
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
      <nav aria-label="Notification types" className="flex gap-2 overflow-x-auto">
        {(Object.keys(CATEGORIES) as Category[]).map((k) => (
          <Link key={k} href={k === "all" ? "/notifications" : `/notifications?type=${k}`} aria-current={cat === k ? "page" : undefined} className={cn("shrink-0", cat === k ? "chip-active" : "chip")}>
            {CATEGORIES[k].label}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <EmptyState icon="🔔" title={cat === "all" ? "You're all caught up" : `No ${CATEGORIES[cat].label.toLowerCase()} notifications`} body="When people follow you, like or comment on your posts, or message you, it shows up here." />
      ) : (
        <ul className="card divide-y divide-white/[0.05] overflow-hidden p-0">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/notifications/${r.id}`} prefetch={false} className={cn("flex items-center gap-3 px-4 py-3.5 transition hover:bg-white/[0.04]", !r.readAt && "bg-brand-500/[0.07]")}>
                <span className="relative">
                  <Avatar user={r.actor} size={40} />
                  <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-zinc-900 bg-zinc-800 text-[10px] text-brand-200" aria-hidden>{ICON[r.type]}</span>
                </span>
                <p className="flex-1 text-sm text-zinc-300">
                  <b className="font-semibold text-white">{r.actor.name}</b> {TEXT[r.type]}
                  <span className="block text-xs text-zinc-500">{timeAgo(r.createdAt)}</span>
                </p>
                {!r.readAt && <span className="h-2.5 w-2.5 rounded-full bg-brand-400 shadow-[0_0_10px_rgb(167_139_250/0.8)]" aria-label="Unread" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
