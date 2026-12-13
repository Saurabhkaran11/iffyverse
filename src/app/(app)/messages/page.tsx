import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireUser } from "@/lib/auth";
import { Avatar, EmptyState, PageHeader } from "@/components/ui";
import { timeAgo } from "@/lib/utils";

export const metadata = { title: "Messages" };

type Thread = {
  other_id: string;
  username: string;
  name: string;
  avatar_url: string | null;
  body: string;
  created_at: string;
  from_me: boolean;
  unread: number;
};

export default async function MessagesPage() {
  const user = await requireUser();
  const threads = (await db.execute(sql`
    with mine as (
      select m.*, case when m.sender_id = ${user.id} then m.recipient_id else m.sender_id end as other_id
      from messages m
      where m.sender_id = ${user.id} or m.recipient_id = ${user.id}
    ), latest as (
      select distinct on (other_id) * from mine order by other_id, created_at desc
    )
    select l.other_id, u.username, u.name, u.avatar_url, l.body, l.created_at,
           (l.sender_id = ${user.id}) as from_me,
           (select count(*)::int from messages x where x.sender_id = l.other_id and x.recipient_id = ${user.id} and x.read_at is null) as unread
    from latest l join users u on u.id = l.other_id
    order by l.created_at desc
  `)) as unknown as Thread[];

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Messages" subtitle="Chats with buyers, sellers and friends." />
      {threads.length === 0 ? (
        <EmptyState title="No conversations yet" body="Message someone from their profile or a marketplace listing." href="/explore" cta="Find people" />
      ) : (
        <div className="card divide-y divide-zinc-100 p-0 dark:divide-zinc-800">
          {threads.map((t) => (
            <Link key={t.other_id} href={`/messages/${t.username}`} className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
              <Avatar user={{ name: t.name, avatarUrl: t.avatar_url }} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className={t.unread ? "font-semibold" : "font-medium"}>{t.name}</p>
                  <span className="text-xs text-zinc-400">{timeAgo(t.created_at)}</span>
                </div>
                <p className={`truncate text-sm ${t.unread ? "text-zinc-900 dark:text-zinc-100" : "text-zinc-500"}`}>
                  {t.from_me && "You: "}{t.body}
                </p>
              </div>
              {t.unread > 0 && <span className="rounded-full bg-brand-600 px-2 text-xs text-white">{t.unread}</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
