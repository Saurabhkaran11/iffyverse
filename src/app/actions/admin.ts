"use server";

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { comments, db, listings, messages, posts, reports, simulations, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { isUuid } from "@/lib/safety";

async function requireAdmin() {
  const user = await requireUser();
  if (!isAdmin(user)) throw new Error("Not allowed");
  return user;
}

function audit(action: string, adminId: string, data: Record<string, string>) {
  console.log(JSON.stringify({ audit: action, adminId, ...data, at: new Date().toISOString() }));
}

async function loadReport(id: string) {
  if (!isUuid(id)) return null;
  const [r] = await db.select().from(reports).where(eq(reports.id, id));
  return r ?? null;
}

/** Who owns the reported item (for suspension). */
async function ownerOf(type: string, id: string): Promise<string | null> {
  const one = async (q: Promise<{ v: string }[]>) => (await q)[0]?.v ?? null;
  switch (type) {
    case "post": return one(db.select({ v: posts.authorId }).from(posts).where(eq(posts.id, id)));
    case "comment": return one(db.select({ v: comments.authorId }).from(comments).where(eq(comments.id, id)));
    case "message": return one(db.select({ v: messages.senderId }).from(messages).where(eq(messages.id, id)));
    case "listing": return one(db.select({ v: listings.sellerId }).from(listings).where(eq(listings.id, id)));
    case "simulation": return one(db.select({ v: simulations.ownerId }).from(simulations).where(eq(simulations.id, id)));
    case "user": return id;
    default: return null;
  }
}

export async function dismissReport(id: string) {
  const admin = await requireAdmin();
  const r = await loadReport(id);
  if (!r) return;
  await db.update(reports).set({ status: "reviewed" }).where(eq(reports.id, id));
  audit("report_dismissed", admin.id, { reportId: id });
  revalidatePath("/admin/reports");
}

export async function removeReportedContent(id: string) {
  const admin = await requireAdmin();
  const r = await loadReport(id);
  if (!r || r.targetType === "user") return;
  const t = r.targetId;
  if (r.targetType === "post") await db.delete(posts).where(eq(posts.id, t));
  if (r.targetType === "comment") await db.delete(comments).where(eq(comments.id, t));
  if (r.targetType === "message") await db.delete(messages).where(eq(messages.id, t));
  if (r.targetType === "listing") await db.delete(listings).where(eq(listings.id, t));
  if (r.targetType === "simulation") await db.delete(simulations).where(eq(simulations.id, t));
  // Close every report about the same item.
  await db.update(reports).set({ status: "actioned" }).where(sql`${reports.targetType} = ${r.targetType} and ${reports.targetId} = ${t}`);
  audit("content_removed", admin.id, { reportId: id, targetType: r.targetType, targetId: t });
  revalidatePath("/", "layout");
}

export async function suspendReportedUser(id: string) {
  const admin = await requireAdmin();
  const r = await loadReport(id);
  if (!r) return;
  const owner = await ownerOf(r.targetType, r.targetId);
  if (!owner || owner === admin.id) return;
  // Suspension also ends every session (session_version bump).
  await db.update(users).set({ suspendedAt: new Date(), sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, owner));
  await db.update(reports).set({ status: "actioned" }).where(eq(reports.id, id));
  audit("user_suspended", admin.id, { reportId: id, userId: owner });
  revalidatePath("/admin/reports");
}

export async function unsuspendUser(userId: string) {
  const admin = await requireAdmin();
  if (!isUuid(userId)) return;
  await db.update(users).set({ suspendedAt: null }).where(eq(users.id, userId));
  audit("user_unsuspended", admin.id, { userId });
  revalidatePath("/admin/reports");
}
