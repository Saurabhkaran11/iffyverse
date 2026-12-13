import "server-only";
import { eq } from "drizzle-orm";
import { db, projectMembers, projects } from "@/db";

export async function getProjectAccess(projectId: string, userId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return null;
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId));
  if (!project) return null;
  const members = await db
    .select({ userId: projectMembers.userId })
    .from(projectMembers)
    .where(eq(projectMembers.projectId, projectId));
  const memberIds = [project.ownerId, ...members.map((m) => m.userId)];
  if (!memberIds.includes(userId)) return null;
  return { project, memberIds, isOwner: project.ownerId === userId };
}
