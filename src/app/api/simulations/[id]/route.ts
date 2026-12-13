import { and, eq } from "drizzle-orm";
import { db, simulations } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { refreshSimulation, toClient } from "@/lib/simulations";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Please log in again." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const [sim] = await db
    .select()
    .from(simulations)
    .where(and(eq(simulations.id, id), eq(simulations.ownerId, user.id)));
  if (!sim) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(toClient(await refreshSimulation(sim)), { headers: { "Cache-Control": "no-store" } });
}
