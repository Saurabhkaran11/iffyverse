/**
 * Fills the database with demo content so a fresh install isn't empty.
 *   npm run seed
 * Demo accounts (password for all: demo-pass-1234): maya, leo, zara
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { inArray } from "drizzle-orm";
import * as s from "../src/db/schema";

const sql = postgres(process.env.DATABASE_URL!, { max: 1, prepare: false });
const db = drizzle(sql, { schema: s });

async function main() {
  const passwordHash = await bcrypt.hash("demo-pass-1234", 10);
  const people = [
    { username: "maya", name: "Maya Chen", email: "maya@demo.iffyverse.app", bio: "Illustrator. I sell prints and draw your OCs." },
    { username: "leo", name: "Leo Rivera", email: "leo@demo.iffyverse.app", bio: "Indie dev building tiny games." },
    { username: "zara", name: "Zara Okafor", email: "zara@demo.iffyverse.app", bio: "Worldbuilder and tabletop GM." },
  ];
  const existing = await db.select().from(s.users).where(inArray(s.users.username, people.map((p) => p.username)));
  if (existing.length) {
    console.log("Demo data already present, skipping.");
    return;
  }
  const [maya, leo, zara] = await db
    .insert(s.users)
    .values(people.map((p) => ({ ...p, passwordHash })))
    .returning();

  await db.insert(s.follows).values([
    { followerId: maya.id, followingId: leo.id },
    { followerId: leo.id, followingId: maya.id },
    { followerId: zara.id, followingId: maya.id },
  ]);
  const [p1, p2] = await db
    .insert(s.posts)
    .values([
      { authorId: maya.id, body: "Just opened commissions for character portraits! Check my listing in the Market 🎨" },
      { authorId: leo.id, body: "Shipped a new build of my puzzle game today. Planning the next sprint in Workspace." },
      { authorId: zara.id, body: "My AI Studio universe now has 12 characters and a full pantheon. Session zero is Friday!" },
    ])
    .returning();
  await db.insert(s.likes).values([
    { postId: p1.id, userId: leo.id },
    { postId: p1.id, userId: zara.id },
    { postId: p2.id, userId: maya.id },
  ]);
  await db.insert(s.comments).values({ postId: p1.id, authorId: leo.id, body: "Booking one for my game's hero!" });

  const [l1] = await db
    .insert(s.listings)
    .values([
      { sellerId: maya.id, title: "Custom character portrait", description: "Full-color digital portrait of your character, 2 revisions included. Delivered in 5 days.", priceCents: 4500, category: "Art & Design" },
      { sellerId: leo.id, title: "Mechanical keyboard (barely used)", description: "75% layout, tactile switches, USB-C. Comes with the original box.", priceCents: 8900, category: "Electronics" },
      { sellerId: zara.id, title: "One-shot tabletop session (online)", description: "A 3-hour fantasy one-shot for up to 5 players. Beginners welcome.", priceCents: 2000, category: "Services" },
    ])
    .returning();
  await db.insert(s.messages).values({ senderId: leo.id, recipientId: maya.id, listingId: l1.id, body: "Hi! Is the portrait slot still open?" });

  const [u] = await db
    .insert(s.universes)
    .values({ ownerId: zara.id, name: "The Glass Archipelago", description: "Islands of living glass where memories can be traded like currency." })
    .returning();
  await db.insert(s.creations).values({
    universeId: u.id,
    kind: "world",
    prompt: "The capital city",
    content: "# Lumen Harbor\n\nThe capital rises from the largest glass isle, its towers humming when the tide comes in. Memory brokers keep stalls along the Prism Docks.",
  });

  const [proj] = await db
    .insert(s.projects)
    .values({ ownerId: leo.id, name: "Puzzle game v1.0", description: "Everything needed to launch on itch.io." })
    .returning();
  await db.insert(s.projectMembers).values({ projectId: proj.id, userId: maya.id });
  await db.insert(s.tasks).values([
    { projectId: proj.id, title: "Final boss level", status: "doing", assigneeId: leo.id },
    { projectId: proj.id, title: "Store page art", status: "todo", assigneeId: maya.id },
    { projectId: proj.id, title: "Sound effects pass", status: "done" },
  ]);
  await db.insert(s.notes).values({ projectId: proj.id, authorId: leo.id, title: "Launch checklist", body: "- Trailer\n- Press kit\n- Discord announcement" });

  console.log("Seeded demo users: maya, leo, zara (password: demo-pass-1234)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
