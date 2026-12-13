"use client";

import { useActionState, useState, useTransition } from "react";
import { addMember, createProject, deleteNote, deleteTask, saveNote, updateTask } from "@/app/actions/work";
import { FormError } from "@/components/ui";
import { cn } from "@/lib/utils";

export function ProjectForm() {
  const [state, action, pending] = useActionState(createProject, undefined);
  return (
    <form action={action} className="card space-y-3">
      <h2 className="font-semibold">New project</h2>
      <input name="name" className="input" placeholder="Project name" required maxLength={80} aria-label="Project name" />
      <textarea name="description" rows={2} className="input" placeholder="What's it about? (optional)" maxLength={500} aria-label="Project description" />
      <FormError message={state?.error} />
      <button className="btn-primary" disabled={pending}>{pending ? "Creating…" : "Create project"}</button>
    </form>
  );
}

export function AddMemberForm({ projectId }: { projectId: string }) {
  const [state, action, pending] = useActionState(addMember.bind(null, projectId), undefined);
  return (
    <form action={action} className="space-y-2">
      <div className="flex gap-2">
        <input name="username" className="input" placeholder="@username" required aria-label="Username to invite" />
        <button className="btn-secondary" disabled={pending}>{pending ? "Inviting…" : "Invite"}</button>
      </div>
      <FormError message={state?.error} />
      {state && "ok" in state && state.ok && <p className="text-xs text-emerald-600" role="status">{state.ok}</p>}
    </form>
  );
}

type Member = { id: string; name: string; username: string };
type Task = { id: string; title: string; status: "todo" | "doing" | "done"; assigneeId: string | null; dueDate: string | null };

const COLUMNS = [
  { id: "todo", label: "To do" },
  { id: "doing", label: "In progress" },
  { id: "done", label: "Done" },
] as const;

export function Board({ projectId, tasks, members }: { projectId: string; tasks: Task[]; members: Member[] }) {
  const [pending, start] = useTransition();
  const [dragId, setDragId] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);

  const move = (taskId: string, status: Task["status"]) => start(() => updateTask(projectId, taskId, { status }));

  return (
    <div className={cn("grid gap-4 md:grid-cols-3", pending && "opacity-80")}>
      {COLUMNS.map((col) => {
        const items = tasks.filter((t) => t.status === col.id);
        return (
          <div
            key={col.id}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => dragId && move(dragId, col.id)}
            className="min-h-40 rounded-2xl bg-zinc-100 p-3 dark:bg-zinc-900/60"
          >
            <h3 className="mb-3 flex items-center justify-between text-sm font-semibold">
              {col.label} <span className="rounded-full bg-white px-2 text-xs text-zinc-500 dark:bg-zinc-800">{items.length}</span>
            </h3>
            <div className="space-y-2">
              {items.map((t) => {
                const overdue = t.dueDate && t.status !== "done" && t.dueDate < today;
                return (
                  <div
                    key={t.id}
                    draggable
                    onDragStart={() => setDragId(t.id)}
                    onDragEnd={() => setDragId(null)}
                    className="card cursor-grab space-y-2 p-3 active:cursor-grabbing"
                  >
                    <p className={cn("text-sm", t.status === "done" && "text-zinc-400 line-through")}>{t.title}</p>
                    {t.dueDate && (
                      <p className={cn("text-xs", overdue ? "font-medium text-red-600" : "text-zinc-500")}>
                        Due {t.dueDate}{overdue && " · overdue"}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <select
                        value={t.status}
                        onChange={(e) => move(t.id, e.target.value as Task["status"])}
                        className="rounded-lg border border-zinc-200 bg-transparent px-1.5 py-1 dark:border-zinc-700"
                        aria-label="Status"
                      >
                        {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                      </select>
                      <select
                        value={t.assigneeId ?? ""}
                        onChange={(e) => start(() => updateTask(projectId, t.id, { assigneeId: e.target.value || null }))}
                        className="max-w-32 rounded-lg border border-zinc-200 bg-transparent px-1.5 py-1 dark:border-zinc-700"
                        aria-label="Assignee"
                      >
                        <option value="">Unassigned</option>
                        {members.map((m) => <option key={m.id} value={m.id}>@{m.username}</option>)}
                      </select>
                      <button
                        className="ml-auto text-zinc-400 hover:text-red-600"
                        onClick={() => confirm("Delete this task?") && start(() => deleteTask(projectId, t.id))}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

type Note = { id: string; title: string; body: string; updatedAt: Date; author: string };

export function Notes({ projectId, notes }: { projectId: string; notes: Note[] }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [, start] = useTransition();
  return (
    <div className="space-y-3">
      {editing === "new" ? (
        <NoteEditor projectId={projectId} onDone={() => setEditing(null)} />
      ) : (
        <button className="btn-secondary" onClick={() => setEditing("new")}>+ New note</button>
      )}
      {notes.length === 0 && editing !== "new" && <p className="text-sm text-zinc-500">No notes yet.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {notes.map((n) =>
          editing === n.id ? (
            <NoteEditor key={n.id} projectId={projectId} note={n} onDone={() => setEditing(null)} />
          ) : (
            <div key={n.id} className="card">
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-semibold">{n.title}</h4>
                <div className="flex shrink-0 gap-2 text-xs">
                  <button className="text-brand-600 hover:underline" onClick={() => setEditing(n.id)}>Edit</button>
                  <button
                    className="text-zinc-400 hover:text-red-600"
                    onClick={() => confirm("Delete this note?") && start(() => deleteNote(projectId, n.id))}
                  >
                    Delete
                  </button>
                </div>
              </div>
              <p className="mt-2 line-clamp-6 whitespace-pre-wrap text-sm text-zinc-600 dark:text-zinc-400">{n.body || "—"}</p>
              <p className="mt-2 text-xs text-zinc-400">by @{n.author} · {new Date(n.updatedAt).toLocaleDateString()}</p>
            </div>
          ),
        )}
      </div>
    </div>
  );
}

function NoteEditor({ projectId, note, onDone }: { projectId: string; note?: Note; onDone: () => void }) {
  const [state, action, pending] = useActionState(
    async (prev: unknown, fd: FormData) => {
      const res = await saveNote(projectId, note?.id ?? null, prev, fd);
      if (res.saved) onDone();
      return res;
    },
    undefined,
  );
  return (
    <form action={action} className="card space-y-2 sm:col-span-2">
      <input name="title" defaultValue={note?.title} className="input font-semibold" placeholder="Note title" required aria-label="Note title" />
      <textarea name="body" defaultValue={note?.body} rows={8} className="input" placeholder="Write anything…" aria-label="Note body" />
      <FormError message={state?.error} />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save note"}</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
