// Automated checks for the demo data. LOCAL database and local server only.
//   npm run demo:check            (start the app first: npm run dev -- -p 3001, or set DEMO_CHECK_URL)
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { SignJWT } from "jose";
import { COMMENTS, LISTINGS, POSTS, PROJECTS, USERS } from "./data.mjs";
import { connect, demoCounts, demoUserIds, uid } from "./lib.mjs";

if (process.env.DEMO_SEED_ALLOW_REMOTE) { console.error("demo:check only runs against a local database."); process.exit(1); }
const sql = connect();
const BASE = process.env.DEMO_CHECK_URL ?? "http://localhost:3001";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) { console.error("demo:check only talks to a local server."); process.exit(1); }
let failed = 0;
const ok = (name, pass, detail = "") => { console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); if (!pass) failed++; };
const ids = demoUserIds();
const others = async () => JSON.stringify({
  users: (await sql`select count(*) n from users where id <> all(${ids})`)[0].n,
  posts: (await sql`select count(*) n, coalesce(max(created_at)::text, '') m from posts where author_id <> all(${ids})`)[0],
  listings: (await sql`select count(*) n from listings where seller_id <> all(${ids})`)[0].n,
  projects: (await sql`select count(*) n from projects where owner_id <> all(${ids})`)[0].n,
  messages: (await sql`select count(*) n from messages where sender_id <> all(${ids})`)[0].n,
  notifications: (await sql`select count(*) n from notifications where actor_id <> all(${ids})`)[0].n,
});
const seed = () => execFileSync("node", ["scripts/demo/seed.mjs"], { env: { ...process.env, DEMO_VIEWER: "", DEMO_PASSWORD: "" }, stdio: "pipe" });

// 1. Idempotency and isolation
const realBefore = await others();
seed(); const first = JSON.stringify(await demoCounts(sql));
seed(); const second = JSON.stringify(await demoCounts(sql));
ok("seed is idempotent (second run changes no counts)", first === second);
ok("records of other accounts are untouched", realBefore === (await others()));
const counts = JSON.parse(second);
ok("expected record counts", counts.users === USERS.length && counts.posts === POSTS.length && counts.comments === COMMENTS.length && counts.listings === LISTINGS.length && counts.projects === PROJECTS.length, `users ${counts.users}, posts ${counts.posts}, comments ${counts.comments}, listings ${counts.listings}, projects ${counts.projects}`);

// 2. Duplicates and integrity
ok("no duplicate demo posts", (await sql`select 1 from posts where author_id = any(${ids}) group by author_id, body having count(*) > 1`).length === 0);
ok("no duplicate notifications", (await sql`select 1 from notifications where actor_id = any(${ids}) group by user_id, actor_id, type, entity_id, created_at having count(*) > 1`).length === 0);
ok("like and comment notifications point at existing posts", (await sql`select 1 from notifications n where n.actor_id = any(${ids}) and n.type in ('like','comment') and not exists (select 1 from posts p where p.id = n.entity_id)`).length === 0);
ok("project notifications point at existing projects", (await sql`select 1 from notifications n where n.actor_id = any(${ids}) and n.type in ('project_member','project_invite') and not exists (select 1 from projects p where p.id = n.entity_id)`).length === 0);
ok("nobody follows themselves", (await sql`select 1 from follows where follower_id = following_id and follower_id = any(${ids})`).length === 0);
ok("no generation jobs were faked (no simulation rows for demo accounts)", counts.simulations === 0);
ok("no purchases were faked (all sample listings are still active)", (await sql`select 1 from listings where seller_id = any(${ids}) and status <> 'active'`).length === 0);
const pw = await sql`select password_hash from users where id = any(${ids})`;
ok("no plaintext passwords", pw.every((r) => r.password_hash === null || /^\$2[aby]\$/.test(r.password_hash)));
ok("every demo profile is labelled", (await sql`select 1 from users where id = any(${ids}) and bio not like '%Demo profile.'`).length === 0);
ok("every sample listing is labelled", (await sql`select 1 from listings where seller_id = any(${ids}) and description not like '%Sample listing for demonstration.'`).length === 0);

// 3. Media
const media = [...(await sql`select image_url u from posts where author_id = any(${ids}) and image_url is not null`), ...(await sql`select image_url u from listings where seller_id = any(${ids}) and image_url is not null`), ...(await sql`select avatar_url u from users where id = any(${ids})`)].map((r) => r.u);
ok("every image file exists in public/", media.every((u) => u.startsWith("/demo/") && existsSync("public" + u)), `${media.length} references`);
ok("post images are not repeated", new Set(POSTS.filter((p) => p[2]).map((p) => p[2])).size === POSTS.filter((p) => p[2]).length);

// 4. Pages, as demo users (needs the local app running)
const token = async (username) => { const [u] = await sql`select id, session_version from users where username = ${username}`; return new SignJWT({ sub: u.id, sv: u.session_version }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("10m").sign(new TextEncoder().encode(process.env.AUTH_SECRET)); };
const get = async (path, tok) => { const res = await fetch(BASE + path, { headers: tok ? { cookie: `iffy_session=${tok}` } : {}, redirect: "manual" }); return { status: res.status, type: res.headers.get("content-type") ?? "", text: await res.text() }; };
let up = true;
try { await fetch(BASE + "/api/health"); } catch { up = false; }
if (!up) ok(`local app reachable at ${BASE} (page checks skipped)`, false);
else {
  const daniel = await token("danielrivera"), ava = await token("avathompson");
  const page = async (path, expect, tok = daniel) => { const r = await get(path, tok); ok(`${path} shows ${JSON.stringify(expect)}`, r.status === 200 && r.text.includes(expect), `status ${r.status}`); };
  await page("/feed", "Lucas Wilson");
  await page("/explore", "/demo/");
  await page("/explore?q=robot", "Robot demo plan");
  await page("/explore?type=creators&q=architecture", "Mia Johnson");
  await page("/market", "Gripper-02 concept drawings");
  await page(`/market/${uid("listing:l-gripper")}`, "Sample listing for demonstration.");
  await page("/market?category=Services", "Storyboard review, 30 minutes");
  await page("/messages", "Lucas Wilson");
  await page("/messages/lucaswilson", "I will send the envelope tomorrow.");
  await page("/notifications", "Lucas Wilson");
  await page("/work", "Gripper-02 build");
  await page(`/work/${uid("project:p-gripper")}`, "Decide fingertip pads");
  await page("/u/sophiachen", "Neon Harbor at 2 a.m.");
  await page("/saved", "/demo/");
  await page("/studio", "Gripper-02 Tests");
  const svg = await get("/demo/neon-city.svg"); ok("illustrations are served", svg.status === 200 && svg.type.includes("svg"));
  const av = await get("/demo/avatars/danielrivera.svg"); ok("avatars are served", av.status === 200 && av.type.includes("svg"));
  // Privacy: a demo user who is not part of a chat or project cannot read it.
  const chat = await get("/messages/lucaswilson", ava); ok("another user cannot read a private chat", !chat.text.includes("I will send the envelope tomorrow."));
  const proj = await get(`/work/${uid("project:p-gripper")}`, ava); ok("a non-member cannot open a project", proj.status === 404 || !proj.text.includes("Decide fingertip pads"), `status ${proj.status}`);
  const studio = await get("/studio", ava); ok("universes stay private to their owner", !studio.text.includes("Gripper-02 Tests"));
  const anon = await get("/feed"); ok("signed-out visitors are sent to sign in", anon.status === 307 || anon.status === 302, `status ${anon.status}`);
}
await sql.end();
console.log(failed ? `\n${failed} check(s) failed` : "\nAll demo-data checks passed");
process.exit(failed ? 1 : 0);
