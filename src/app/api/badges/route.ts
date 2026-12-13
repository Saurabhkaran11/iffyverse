import { getCurrentUser } from "@/lib/auth";
import { getBadges } from "@/lib/badges";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Please log in again." }, { status: 401 });
  return Response.json(await getBadges(user.id), { headers: { "Cache-Control": "private, no-store" } });
}
