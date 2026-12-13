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
        <EmptyState icon="💬" title="No conversations yet" body="Message someone from their profile or a marketplace listing." href="/explore" cta="Find people" />
      ) : (
        <div className="card divide-y divide-white/[0.05] overflow-hidden p-0">
          {threads.map((t) => (
            <Link key={t.other_id} href={`/messages/${t.username}`} className={`relative flex items-center gap-3 px-4 py-3.5 transition hover:bg-white/[0.04] ${t.unread ? "bg-brand-500/[0.06]" : ""}`}>
              {t.unread > 0 && <span className="absolute inset-y-3 left-0 w-[3px] rounded-full bg-brand-400" aria-hidden />}
              <Avatar user={{ name: t.name, avatarUrl: t.avatar_url }} size={44} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className={`truncate text-[15px] text-white ${t.unread ? "font-semibold" : "font-medium"}`}>{t.name}</p>
                  <span className="ml-auto shrink-0 text-xs text-zinc-500">{timeAgo(t.created_at)}</span>
                </div>
                <p className={`truncate text-sm ${t.unread ? "text-zinc-100" : "text-zinc-500"}`}>
                  {t.from_me && "You: "}{t.body || "📷 Photo"}
                </p>
              </div>
              {t.unread > 0 && <span className="min-w-5 rounded-full bg-brand-500 px-1.5 text-center text-[11px] leading-5 font-semibold text-white" aria-label={`${t.unread} unread`}>{t.unread}</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
