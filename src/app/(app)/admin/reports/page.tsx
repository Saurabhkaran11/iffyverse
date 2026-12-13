import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq, isNotNull } from "drizzle-orm";
import { comments, db, listings, messages, posts, reports, simulations, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { globalUsage } from "@/lib/quota";
import { dismissReport, removeReportedContent, suspendReportedUser, unsuspendUser } from "@/app/actions/admin";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { EmptyState, PageHeader } from "@/components/ui";
import { timeAgo } from "@/lib/utils";

export const metadata = { title: "Moderation" };

async function preview(type: string, id: string): Promise<{ text: string; href?: string }> {
  const one = async <T,>(q: Promise<T[]>) => (await q)[0];
  switch (type) {
    case "post": {
      const p = await one(db.select({ body: posts.body }).from(posts).where(eq(posts.id, id)));
      return p ? { text: p.body } : { text: "(deleted)" };
    }
    case "comment": {
      const c = await one(db.select({ body: comments.body }).from(comments).where(eq(comments.id, id)));
      return c ? { text: c.body } : { text: "(deleted)" };
    }
    case "message": {
      const m = await one(db.select({ body: messages.body }).from(messages).where(eq(messages.id, id)));
      return m ? { text: m.body } : { text: "(deleted)" };
    }
    case "listing": {
      const l = await one(db.select({ title: listings.title }).from(listings).where(eq(listings.id, id)));
      return l ? { text: l.title, href: `/market/${id}` } : { text: "(deleted)" };
    }
    case "simulation": {
      const s = await one(db.select({ w: simulations.whatIf }).from(simulations).where(eq(simulations.id, id)));
      return s ? { text: `What if ${s.w}` } : { text: "(deleted)" };
    }
    case "user": {
      const u = await one(db.select({ username: users.username, name: users.name }).from(users).where(eq(users.id, id)));
      return u ? { text: `${u.name} (@${u.username})`, href: `/u/${u.username}` } : { text: "(deleted)" };
    }
  }
  return { text: "" };
}

export default async function ModerationPage() {
  const me = await requireUser();
  if (!isAdmin(me)) notFound(); // hidden from everyone who isn't a moderator

  const open = await db
    .select({ r: reports, reporter: users.username })
    .from(reports)
    .innerJoin(users, eq(users.id, reports.reporterId))
    .where(eq(reports.status, "open"))
    .orderBy(desc(reports.createdAt))
    .limit(100);
  const items = await Promise.all(open.map(async (o) => ({ ...o, preview: await preview(o.r.targetType, o.r.targetId) })));
  const suspended = await db
    .select({ id: users.id, username: users.username, suspendedAt: users.suspendedAt })
    .from(users)
    .where(isNotNull(users.suspendedAt))
    .limit(50);

  const usage = await globalUsage();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="card" aria-label="AI usage in the last 24 hours">
        <p className="eyebrow">AI usage · last 24 hours</p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {usage.map((u) => {
            const pct = u.limit ? Math.min(100, Math.round((u.used / u.limit) * 100)) : 100;
            return (
              <div key={u.kind}>
                <p className="text-sm text-zinc-300">
                  <b className="text-white">{u.used}</b> of {u.limit} {u.kind === "simulation" ? "PAN 2 simulations" : "Claude creations"} · {u.users} user{u.users === 1 ? "" : "s"}
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${u.kind} usage`}>
                  <div className={pct >= 80 ? "h-full rounded-full bg-amber-400" : "h-full rounded-full bg-gradient-to-r from-brand-500 to-signal"} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>
      <PageHeader title="Moderation" subtitle={`${items.length} open report${items.length === 1 ? "" : "s"}. Every action is written to the audit log.`} />
      {items.length === 0 ? (
        <EmptyState title="No open reports" body="Reports from the Report buttons land here." />
      ) : (
        <ul className="space-y-3">
          {items.map(({ r, reporter, preview: p }) => (
            <li key={r.id} className="card space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                <span className="rounded-full bg-red-100 px-2 py-0.5 font-medium text-red-700 dark:bg-red-950 dark:text-red-300">{r.targetType}</span>
                <span>reported by @{reporter}</span>
                <span className="ml-auto">{timeAgo(r.createdAt)}</span>
              </div>
              <p className="text-sm"><b>Reason:</b> {r.reason}</p>
              <blockquote className="whitespace-pre-wrap break-words rounded-lg bg-zinc-50 p-3 text-sm dark:bg-zinc-800/60">
                {p.href ? <Link href={p.href} className="text-brand-300 hover:underline">{p.text}</Link> : p.text}
              </blockquote>
              <div className="flex flex-wrap gap-2">
                <form action={dismissReport.bind(null, r.id)}><button className="btn-secondary text-xs">Dismiss</button></form>
                {r.targetType !== "user" && (
                  <form action={removeReportedContent.bind(null, r.id)}>
                    <ConfirmSubmit message="Remove this content for everyone?" className="btn-secondary text-xs text-red-600">Remove content</ConfirmSubmit>
                  </form>
                )}
                <form action={suspendReportedUser.bind(null, r.id)}>
                  <ConfirmSubmit message="Suspend the author? They'll be signed out everywhere and can't sign in." className="btn text-xs bg-red-600 text-white hover:bg-red-700">Suspend author</ConfirmSubmit>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
      {suspended.length > 0 && (
        <section className="card space-y-2">
          <h2 className="font-semibold">Suspended accounts</h2>
          <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
            {suspended.map((u) => (
              <li key={u.id} className="flex items-center justify-between py-2">
                <span>@{u.username} · {u.suspendedAt && timeAgo(u.suspendedAt)}</span>
                <form action={unsuspendUser.bind(null, u.id)}><button className="btn-ghost text-xs">Lift suspension</button></form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
