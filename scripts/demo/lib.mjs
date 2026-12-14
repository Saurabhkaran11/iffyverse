// Shared helpers for the demo-data scripts.
import "dotenv/config";
import { createHash } from "node:crypto";
import postgres from "postgres";
import { DEMO_EMAIL_DOMAIN, USERS } from "./data.mjs";

/** Deterministic UUID for a demo record, so re-running the seed can never create a second copy. */
export function uid(key) {
  const h = createHash("sha1").update("iffyverse-demo:" + key).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
export const hashInt = (key) => parseInt(createHash("sha1").update(key).digest("hex").slice(0, 8), 16);
export const demoUserIds = () => USERS.map(([username]) => uid("user:" + username));
export const emailOf = (username) => `${username}@${DEMO_EMAIL_DOMAIN}`;

/**
 * Connects to DATABASE_URL. Refuses anything that is not a local database unless
 * DEMO_SEED_ALLOW_REMOTE=yes is set by the person running the command.
 */
export function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  let host = "";
  try { host = new URL(url).hostname; } catch {}
  const local = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(host);
  if (!local && process.env.DEMO_SEED_ALLOW_REMOTE !== "yes") {
    throw new Error("Refusing to touch a non-local database. To run against staging or production on purpose, set DEMO_SEED_ALLOW_REMOTE=yes.");
  }
  console.log(`Database: ${local ? "local" : "REMOTE"} (${host})`);
  return postgres(url, { max: 1, prepare: false, onnotice: () => {} });
}

/** Row counts for everything the demo owns. */
export async function demoCounts(sql) {
  const ids = demoUserIds();
  const one = async (q) => Number((await q)[0].n);
  return {
    users: await one(sql`select count(*) n from users where id = any(${ids})`),
    follows: await one(sql`select count(*) n from follows where follower_id = any(${ids}) or following_id = any(${ids})`),
    posts: await one(sql`select count(*) n from posts where author_id = any(${ids})`),
    likes: await one(sql`select count(*) n from likes where user_id = any(${ids})`),
    comments: await one(sql`select count(*) n from comments where author_id = any(${ids})`),
    saved_posts: await one(sql`select count(*) n from saved_posts where user_id = any(${ids})`),
    universes: await one(sql`select count(*) n from universes where owner_id = any(${ids})`),
    creations: await one(sql`select count(*) n from creations c join universes u on u.id = c.universe_id where u.owner_id = any(${ids})`),
    simulations: await one(sql`select count(*) n from simulations where owner_id = any(${ids})`),
    listings: await one(sql`select count(*) n from listings where seller_id = any(${ids})`),
    listing_favorites: await one(sql`select count(*) n from listing_favorites where user_id = any(${ids})`),
    messages: await one(sql`select count(*) n from messages where sender_id = any(${ids})`),
    projects: await one(sql`select count(*) n from projects where owner_id = any(${ids})`),
    project_members: await one(sql`select count(*) n from project_members pm join projects p on p.id = pm.project_id where p.owner_id = any(${ids})`),
    project_invites: await one(sql`select count(*) n from project_invites where invited_by = any(${ids})`),
    tasks: await one(sql`select count(*) n from tasks t join projects p on p.id = t.project_id where p.owner_id = any(${ids})`),
    notes: await one(sql`select count(*) n from notes where author_id = any(${ids})`),
    notifications: await one(sql`select count(*) n from notifications where actor_id = any(${ids})`),
  };
}
