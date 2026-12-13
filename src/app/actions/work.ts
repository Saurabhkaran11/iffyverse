"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, notes, projectInvites, projectMembers, projects, tasks, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { getProjectAccess } from "@/lib/work";
import { isBlockedEither, isUuid, notify, track } from "@/lib/safety";

async function requireProject(projectId: string) {
  const user = await requireUser();
  const access = await getProjectAccess(projectId, user.id);
  if (!access) throw new Error("Project not found");
  return { user, ...access };
}

export async function createProject(_: unknown, formData: FormData) {
  const user = await requireUser();
  const parsed = z
    .object({ name: z.string().trim().min(1, "Name your project").max(80), description: z.string().trim().max(500) })
    .safeParse({ name: formData.get("name") ?? "", description: formData.get("description") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const [p] = await db.insert(projects).values({ ownerId: user.id, ...parsed.data }).returning({ id: projects.id });
  track("project_created", user.id);
  redirect(`/work/${p.id}`);
}

export async function deleteProject(projectId: string) {
  const { isOwner } = await requireProject(projectId);
  if (!isOwner) return;
  await db.delete(projects).where(eq(projects.id, projectId));
  redirect("/work");
}

/** Sends an invitation; the person joins only after they accept it. */
export async function addMember(projectId: string, _: unknown, formData: FormData) {
  const { isOwner, project, memberIds } = await requireProject(projectId);
  if (!isOwner) return { error: "Only the owner can invite members" };
  const username = String(formData.get("username") ?? "").trim().replace(/^@/, "").toLowerCase();
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.username, username));
  if (!u) return { error: `No user called @${username}` };
  if (u.id === project.ownerId) return { error: "That's you!" };
  if (memberIds.includes(u.id)) return { error: `@${username} is already a member` };
  if (await isBlockedEither(project.ownerId, u.id)) return { error: `You can't invite @${username}` };
  const added = await db.insert(projectInvites).values({ projectId, userId: u.id, invitedBy: project.ownerId }).onConflictDoNothing().returning();
  if (!added.length) return { error: `@${username} already has an invitation` };
  await notify(u.id, project.ownerId, "project_invite", projectId);
  revalidatePath(`/work/${projectId}`);
  return { error: undefined, ok: `Invitation sent to @${username}` };
}

export async function cancelInvite(projectId: string, userId: string) {
  const { isOwner } = await requireProject(projectId);
  if (!isOwner || !isUuid(userId)) return;
  await db.delete(projectInvites).where(and(eq(projectInvites.projectId, projectId), eq(projectInvites.userId, userId)));
  revalidatePath(`/work/${projectId}`);
}

export async function respondToInvite(projectId: string, accept: boolean) {
  const user = await requireUser();
  if (!isUuid(projectId)) return;
  const removed = await db
    .delete(projectInvites)
    .where(and(eq(projectInvites.projectId, projectId), eq(projectInvites.userId, user.id)))
    .returning();
  if (!removed.length) return; // no invitation: nothing to accept
  if (accept) {
    await db.insert(projectMembers).values({ projectId, userId: user.id }).onConflictDoNothing();
    await notify(removed[0].invitedBy, user.id, "project_member", projectId);
    track("project_invite_accepted", user.id);
    revalidatePath("/work");
    redirect(`/work/${projectId}`);
  }
  revalidatePath("/work");
}

export async function removeMember(projectId: string, userId: string) {
  const { isOwner, user } = await requireProject(projectId);
  if (!isUuid(userId) || (!isOwner && userId !== user.id)) return;
  await db.delete(projectMembers).where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)));
  await db.update(tasks).set({ assigneeId: null }).where(and(eq(tasks.projectId, projectId), eq(tasks.assigneeId, userId)));
  if (userId === user.id && !isOwner) redirect("/work");
  revalidatePath(`/work/${projectId}`);
}

export async function addTask(projectId: string, formData: FormData) {
  await requireProject(projectId);
  const title = String(formData.get("title") ?? "").trim().slice(0, 200);
  const dueDate = String(formData.get("dueDate") ?? "").trim();
  if (!title) return;
  await db.insert(tasks).values({
    projectId,
    title,
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : null,
  });
  revalidatePath(`/work/${projectId}`);
}

export async function updateTask(
  projectId: string,
  taskId: string,
  patch: { status?: "todo" | "doing" | "done"; assigneeId?: string | null },
) {
  const { memberIds } = await requireProject(projectId);
  const set: Partial<typeof tasks.$inferInsert> = {};
  if (patch.status && ["todo", "doing", "done"].includes(patch.status)) set.status = patch.status;
  if (patch.assigneeId !== undefined) {
    if (patch.assigneeId !== null && !memberIds.includes(patch.assigneeId)) return;
    set.assigneeId = patch.assigneeId;
  }
  if (!Object.keys(set).length) return;
  await db.update(tasks).set(set).where(and(eq(tasks.id, taskId), eq(tasks.projectId, projectId)));
  revalidatePath(`/work/${projectId}`);
}

export async function deleteTask(projectId: string, taskId: string) {
  await requireProject(projectId);
  await db.delete(tasks).where(and(eq(tasks.id, taskId), eq(tasks.projectId, projectId)));
  revalidatePath(`/work/${projectId}`);
}

export async function saveNote(projectId: string, noteId: string | null, _: unknown, formData: FormData) {
  const { user } = await requireProject(projectId);
  const title = String(formData.get("title") ?? "").trim().slice(0, 120);
  const body = String(formData.get("body") ?? "").slice(0, 20000);
  if (!title) return { error: "Give the note a title", saved: false };
  if (noteId) {
    await db
      .update(notes)
      .set({ title, body, updatedAt: new Date() })
      .where(and(eq(notes.id, noteId), eq(notes.projectId, projectId)));
  } else {
    await db.insert(notes).values({ projectId, authorId: user.id, title, body });
  }
  revalidatePath(`/work/${projectId}`);
  return { error: undefined, saved: true };
}

export async function deleteNote(projectId: string, noteId: string) {
  await requireProject(projectId);
  await db.delete(notes).where(and(eq(notes.id, noteId), eq(notes.projectId, projectId)));
  revalidatePath(`/work/${projectId}`);
}
