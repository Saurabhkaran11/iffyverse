import Link from "next/link";
import { desc, eq, inArray, or, sql } from "drizzle-orm";
import { db, projectMembers, projects, tasks } from "@/db";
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

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Workspace" subtitle="Plan projects with tasks and notes, alone or with your team." />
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
