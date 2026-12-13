import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { db, notes, projectInvites, tasks, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { getProjectAccess } from "@/lib/work";
import { addTask, cancelInvite, deleteProject, removeMember } from "@/app/actions/work";
import { AddMemberForm, Board, Notes } from "@/components/work-forms";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { SubmitButton } from "@/components/submit-button";
import { Avatar } from "@/components/ui";

export const metadata = { title: "Project" };

export default async function ProjectPage({ params }: PageProps<"/work/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const access = await getProjectAccess(id, user.id);
  if (!access) notFound();
  const { project, memberIds, isOwner } = access;

  const pending = isOwner
    ? await db
        .select({ id: users.id, username: users.username })
        .from(projectInvites)
        .innerJoin(users, eq(users.id, projectInvites.userId))
        .where(eq(projectInvites.projectId, project.id))
    : [];
  const [members, taskRows, noteRows] = await Promise.all([
    db.select({ id: users.id, name: users.name, username: users.username, avatarUrl: users.avatarUrl }).from(users).where(inArray(users.id, memberIds)),
    db.select().from(tasks).where(eq(tasks.projectId, id)).orderBy(asc(tasks.createdAt)),
    db
      .select({ id: notes.id, title: notes.title, body: notes.body, updatedAt: notes.updatedAt, author: users.username })
      .from(notes)
      .innerJoin(users, eq(users.id, notes.authorId))
      .where(eq(notes.projectId, id))
      .orderBy(desc(notes.updatedAt)),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <Link href="/work" className="text-sm text-zinc-500 hover:underline">← All projects</Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{project.name}</h1>
            {project.description && <p className="mt-1 text-sm text-zinc-500">{project.description}</p>}
          </div>
          {isOwner ? (
            <form action={deleteProject.bind(null, project.id)}>
              <ConfirmSubmit message="Delete this project, its tasks and notes?" className="btn-ghost text-sm text-red-600">Delete project</ConfirmSubmit>
            </form>
          ) : (
            <form action={removeMember.bind(null, project.id, user.id)}>
              <ConfirmSubmit message="Leave this project?" className="btn-ghost text-sm text-red-600">Leave project</ConfirmSubmit>
            </form>
          )}
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Tasks</h2>
        <form action={addTask.bind(null, project.id)} className="flex flex-wrap gap-2">
          <input name="title" className="input min-w-48 flex-1" placeholder="Add a task…" required maxLength={200} aria-label="Task title" />
          <input name="dueDate" type="date" className="input w-auto" aria-label="Due date" />
          <SubmitButton pendingText="Adding…">Add task</SubmitButton>
        </form>
        <Board projectId={project.id} tasks={taskRows} members={members} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Notes</h2>
        <Notes projectId={project.id} notes={noteRows} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Team</h2>
        <div className="card space-y-3">
          {members.map((m) => (
            <div key={m.id} className="flex items-center gap-3">
              <Avatar user={m} size={32} />
              <Link href={`/u/${m.username}`} className="text-sm font-medium hover:underline">{m.name}</Link>
              <span className="text-xs text-zinc-500">@{m.username}{m.id === project.ownerId && " · owner"}</span>
              {isOwner && m.id !== project.ownerId && (
                <form action={removeMember.bind(null, project.id, m.id)} className="ml-auto">
                  <button className="text-xs text-zinc-400 hover:text-red-600">Remove</button>
                </form>
              )}
            </div>
          ))}
          {isOwner && pending.length > 0 && (
            <div className="space-y-1 text-sm">
              <p className="text-xs font-medium text-zinc-500">Invited (waiting for them to accept)</p>
              {pending.map((p) => (
                <div key={p.id} className="flex items-center justify-between">
                  <span>@{p.username}</span>
                  <form action={cancelInvite.bind(null, project.id, p.id)}><button className="btn-ghost text-xs">Cancel</button></form>
                </div>
              ))}
            </div>
          )}
          {isOwner && <AddMemberForm projectId={project.id} />}
        </div>
      </section>
    </div>
  );
}
