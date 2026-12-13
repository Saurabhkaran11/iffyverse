import Link from "next/link";
import { desc, eq, inArray, or, sql } from "drizzle-orm";
import { db, projectInvites, projectMembers, projects, tasks, users } from "@/db";
import { respondToInvite } from "@/app/actions/work";
import { requireUser } from "@/lib/auth";
import { ProjectForm } from "@/components/work-forms";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Workspace" };

export default async function WorkPage() {
  const user = await requireUser();
  const list = await db
    .select({
      id: projects.id,
      name: projects.name,
      description: projects.description,
      ownerId: projects.ownerId,
      total: sql<number>`(select count(*)::int from ${tasks} where ${tasks.projectId} = ${projects.id})`,
      done: sql<number>`(select count(*)::int from ${tasks} where ${tasks.projectId} = ${projects.id} and ${tasks.status} = 'done')`,
    })
    .from(projects)
    .where(
      or(
        eq(projects.ownerId, user.id),
        inArray(projects.id, db.select({ id: projectMembers.projectId }).from(projectMembers).where(eq(projectMembers.userId, user.id))),
      ),
    )
    .orderBy(desc(projects.createdAt));
  const invites = await db
    .select({ projectId: projects.id, name: projects.name, from: users.username })
    .from(projectInvites)
    .innerJoin(projects, eq(projects.id, projectInvites.projectId))
    .innerJoin(users, eq(users.id, projectInvites.invitedBy))
    .where(eq(projectInvites.userId, user.id));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Workspace" subtitle="Plan projects with tasks and notes, alone or with your team." />
      {invites.length > 0 && (
        <section className="card space-y-3 border-brand-500" aria-label="Project invitations">
          <h2 className="font-semibold">Invitations</h2>
          {invites.map((i) => (
            <div key={i.projectId} className="flex flex-wrap items-center gap-3 text-sm">
              <span className="flex-1">@{i.from} invited you to <b>{i.name}</b></span>
              <form action={respondToInvite.bind(null, i.projectId, true)}><button className="btn-primary text-xs">Accept</button></form>
              <form action={respondToInvite.bind(null, i.projectId, false)}><button className="btn-secondary text-xs">Decline</button></form>
            </div>
          ))}
        </section>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <ProjectForm />
        <div className="space-y-3">
          {list.length === 0 && <div className="card text-sm text-zinc-500">No projects yet. Create one to get a task board and shared notes.</div>}
          {list.map((p) => {
            const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
            return (
              <Link key={p.id} href={`/work/${p.id}`} className="card block transition hover:border-brand-500">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold">{p.name}</h3>
                  {p.ownerId !== user.id && <span className="text-xs text-zinc-500">Shared with you</span>}
                </div>
                {p.description && <p className="mt-1 line-clamp-2 text-sm text-zinc-500">{p.description}</p>}
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div className="h-full rounded-full bg-brand-600" style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-1 text-xs text-zinc-500">{p.done}/{p.total} tasks done</p>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
