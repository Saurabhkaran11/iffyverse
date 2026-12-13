import { eq, inArray, or } from "drizzle-orm";
import { comments, creations, db, follows, listings, messages, notes, posts, projects, simulations, universes, users } from "@/db";
import { getCurrentUser } from "@/lib/auth";

/** Downloads everything this account created, as JSON. Only the signed-in user's own data. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Please log in again." }, { status: 401 });
  const id = user.id;
  const [profile] = await db
    .select({ id: users.id, email: users.email, username: users.username, name: users.name, bio: users.bio, avatarUrl: users.avatarUrl, createdAt: users.createdAt })
    .from(users)
    .where(eq(users.id, id));
  const data = {
    exportedAt: new Date().toISOString(),
    profile,
    posts: await db.select().from(posts).where(eq(posts.authorId, id)),
    comments: await db.select().from(comments).where(eq(comments.authorId, id)),
    following: await db.select({ userId: follows.followingId, since: follows.createdAt }).from(follows).where(eq(follows.followerId, id)),
    universes: await db.select().from(universes).where(eq(universes.ownerId, id)),
    creations: await db
      .select()
      .from(creations)
      .where(inArray(creations.universeId, db.select({ id: universes.id }).from(universes).where(eq(universes.ownerId, id)))),
    simulations: await db.select().from(simulations).where(eq(simulations.ownerId, id)),
    listings: await db.select().from(listings).where(eq(listings.sellerId, id)),
    messages: await db.select().from(messages).where(or(eq(messages.senderId, id), eq(messages.recipientId, id))),
    projects: await db.select().from(projects).where(eq(projects.ownerId, id)),
    notes: await db.select().from(notes).where(eq(notes.authorId, id)),
  };
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="iffyverse-${user.username}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
