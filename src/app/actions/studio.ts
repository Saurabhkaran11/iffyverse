"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { creations, db, universes } from "@/db";
import { requireUser } from "@/lib/auth";

export async function createUniverse(_: unknown, formData: FormData) {
  const user = await requireUser();
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Give your universe a name").max(80),
      description: z.string().trim().max(1000),
    })
    .safeParse({ name: formData.get("name") ?? "", description: formData.get("description") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const [u] = await db.insert(universes).values({ ownerId: user.id, ...parsed.data }).returning({ id: universes.id });
  redirect(`/studio/${u.id}`);
}

export async function deleteUniverse(id: string) {
  const user = await requireUser();
  await db.delete(universes).where(and(eq(universes.id, id), eq(universes.ownerId, user.id)));
  redirect("/studio");
}

export async function deleteCreation(id: string, universeId: string) {
  const user = await requireUser();
  const [u] = await db
    .select({ id: universes.id })
    .from(universes)
    .where(and(eq(universes.id, universeId), eq(universes.ownerId, user.id)));
  if (!u) return;
  await db.delete(creations).where(and(eq(creations.id, id), eq(creations.universeId, universeId)));
  revalidatePath(`/studio/${universeId}`);
}
