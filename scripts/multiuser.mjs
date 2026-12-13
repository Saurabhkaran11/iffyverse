// Multi-user authorization & messaging test (users A, B, C) against a LOCAL server and LOCAL database.
// Usage: start the app (npm run dev -- -p 3001), then: node scripts/multiuser.mjs
// Refuses to run against anything that isn't localhost, so it can never touch production data.
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import pg from "postgres";

const env = { ...Object.fromEntries(readFileSync(".env", "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")])), ...process.env };
const BASE = env.TEST_BASE_URL ?? "http://localhost:3001";
if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(BASE) || !/(@|:\/\/)(localhost|127\.0\.0\.1)[:/]/.test(env.DATABASE_URL ?? "")) {
  console.error("Refusing to run: TEST_BASE_URL and DATABASE_URL must both point at localhost.");
  process.exit(1);
}
const sql = (pg.default ?? pg)(env.DATABASE_URL);
const secret = new TextEncoder().encode(env.AUTH_SECRET);
let failed = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` (${extra})` : ""}`);
  if (!ok) failed++;
};

const run = randomUUID().slice(0, 6);
async function makeUser(tag) {
  const username = `t_${tag}_${run}`;
  const [u] = await sql`insert into users (email, username, name) values (${username + "@example.test"}, ${username}, ${"Test " + tag.toUpperCase()}) returning id, username`;
  const token = await new SignJWT({ sub: u.id, sv: 0 }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(secret);
  return { ...u, h: { cookie: `iffy_session=${token}`, origin: BASE } };
}
const A = await makeUser("a"), B = await makeUser("b"), C = await makeUser("c");
// Moderator: the server must be started with ADMIN_USERNAMES=iffytestmod (see docs/TESTING note in CHANGELOG).
await sql`delete from users where username = 'iffytestmod'`;
const [modRow] = await sql`insert into users (email, username, name) values ('iffytestmod@example.test', 'iffytestmod', 'Test Mod') returning id, username`;
const M = { ...modRow, h: { cookie: `iffy_session=${await new SignJWT({ sub: modRow.id, sv: 0 }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(secret)}`, origin: BASE } };
const page = async (u, path) => { const r = await api(u, path, { redirect: "manual" }); return { status: r.status, html: await r.text() }; };
// 1×1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const api = (u, path, init = {}) => fetch(BASE + path, { ...init, headers: { ...u.h, ...(init.headers ?? {}) } });
const send = (from, to, body, clientId = randomUUID()) =>
  api(from, `/api/messages/${to.username}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body, clientId }) });

try {
  // A → B, durable and idempotent
  const cid = randomUUID();
  let r = await send(A, B, "hi B, it's A", cid);
  const first = await r.json();
  check("A can message B", r.status === 201, `status ${r.status}`);
  r = await send(A, B, "hi B, it's A", cid);
  const again = await r.json();
  check("retrying the same send does not duplicate", r.ok && again.message.id === first.message.id);
  const [{ n }] = await sql`select count(*)::int as n from messages where sender_id = ${A.id} and recipient_id = ${B.id}`;
  check("exactly one row stored", n === 1, `rows ${n}`);

  // B receives, unread → read, A sees "Seen"
  let badges = await (await api(B, "/api/badges")).json();
  check("B has 1 unread message and a notification", badges.messages === 1 && badges.notifications >= 1, JSON.stringify(badges));
  r = await api(B, `/api/messages/${A.username}?after=${encodeURIComponent(new Date(0).toISOString())}`);
  let thread = await r.json();
  check("B sees A's message", thread.messages.some((m) => m.id === first.message.id));
  badges = await (await api(B, "/api/badges")).json();
  check("opening the chat clears B's unread count", badges.messages === 0);
  r = await send(B, A, "hey A!");
  check("B replies", r.status === 201);
  thread = await (await api(A, `/api/messages/${B.username}`)).json();
  check("A sees the reply and a read receipt", thread.messages.length === 2 && !!thread.seenAt);
  check("messages are ordered oldest → newest", thread.messages[0].senderId === A.id && thread.messages[1].senderId === B.id);

  // C cannot see A↔B
  const cView = await (await api(C, `/api/messages/${A.username}`)).json();
  check("C cannot see A↔B messages", !cView.messages.some((m) => m.id === first.message.id) && cView.messages.length === 0);
  const [{ leaked }] = await sql`select count(*)::int as leaked from messages where (sender_id = ${C.id} or recipient_id = ${C.id})`;
  check("C has no conversations", leaked === 0);

  // Unauthenticated and revoked sessions
  r = await fetch(`${BASE}/api/messages/${B.username}`);
  check("no session → 401", r.status === 401);
  r = await fetch(`${BASE}/api/account/export`);
  check("data export needs a session", r.status === 401);
  const exp = await (await api(A, "/api/account/export")).json();
  check("A's export has only A's data", exp.profile.id === A.id && exp.messages.every((m) => m.senderId === A.id || m.recipientId === A.id));

  // Simulations: C cannot continue A's clip
  const [uni] = await sql`insert into universes (owner_id, name, description) values (${A.id}, 'A world', '') returning id`;
  const [sim] = await sql`insert into simulations (universe_id, owner_id, what_if, image_url, caption, seconds, seed, mode, status, last_frame_url) values (${uni.id}, ${A.id}, 'x', '/x.png', '', 5, 1, 'demo', 'done', '/x.png') returning id`;
  const [cUni] = await sql`insert into universes (owner_id, name, description) values (${C.id}, 'C world', '') returning id`;
  const fd = new FormData();
  fd.set("universeId", cUni.id); fd.set("whatIf", "steal the clip"); fd.set("seconds", "5"); fd.set("parentId", sim.id);
  r = await api(C, "/api/simulations", { method: "POST", body: fd });
  check("C cannot continue A's simulation", r.status === 404, `status ${r.status}`);
  r = await api(C, `/api/simulations/${sim.id}`);
  check("C cannot read A's simulation", r.status === 404 || r.status === 403, `status ${r.status}`);

  // Typing indicator: visible to the peer only
  r = await api(A, `/api/messages/${B.username}/typing`, { method: "POST" });
  check("typing heartbeat accepted", r.status === 204);
  thread = await (await api(B, `/api/messages/${A.username}?after=${encodeURIComponent(new Date().toISOString())}`)).json();
  check("B sees 'A is typing'", thread.typing === true);
  thread = await (await api(C, `/api/messages/${A.username}`)).json();
  check("C does not see A typing to B", thread.typing === false);

  // Presence: online after activity; hidden when either side turns it off
  await api(B, "/api/badges");
  thread = await (await api(A, `/api/messages/${B.username}`)).json();
  check("A sees B online", thread.presence?.online === true, JSON.stringify(thread.presence));
  await sql`update users set show_presence = false where id = ${B.id}`;
  thread = await (await api(A, `/api/messages/${B.username}`)).json();
  check("B hid status → A sees nothing", thread.presence === null);
  await sql`update users set show_presence = true where id = ${B.id}`;

  // Photo messages
  const pf = new FormData();
  pf.set("body", ""); pf.set("clientId", randomUUID()); pf.set("image", new Blob([PNG], { type: "image/png" }), "p.png");
  r = await api(A, `/api/messages/${B.username}`, { method: "POST", body: pf });
  const photo = await r.json();
  check("A sends B a photo", r.status === 201 && !!photo.message?.imageUrl, `status ${r.status}`);
  if (photo.message?.imageUrl) check("photo is served", (await fetch(BASE + photo.message.imageUrl)).ok);
  const bad = new FormData();
  bad.set("clientId", randomUUID()); bad.set("image", new Blob(["<svg/>"], { type: "image/svg+xml" }), "x.svg");
  r = await api(A, `/api/messages/${B.username}`, { method: "POST", body: bad });
  check("non-photo attachment rejected", r.status === 400, `status ${r.status}`);

  // Work invitations: an invite alone gives no access
  const [proj] = await sql`insert into projects (owner_id, name, description) values (${A.id}, 'Secret plan', '') returning id`;
  await sql`insert into project_invites (project_id, user_id, invited_by) values (${proj.id}, ${C.id}, ${A.id})`;
  let pg1 = await page(C, "/work");
  check("C sees the invitation", pg1.html.includes("Secret plan") && pg1.html.includes("Accept"));
  pg1 = await page(C, `/work/${proj.id}`);
  check("invited-but-not-accepted C can't open the project", pg1.status === 404 || !pg1.html.includes("Secret plan"), `status ${pg1.status}`);
  pg1 = await page(B, "/work");
  check("B sees no invitation", !pg1.html.includes("Secret plan"));

  // Listings: only the seller can edit
  const [lst] = await sql`insert into listings (seller_id, title, description, price_cents, category) values (${A.id}, 'A bike', 'ok', 1000, 'Other') returning id`;
  pg1 = await page(C, `/market/${lst.id}/edit`);
  check("C can't open A's listing editor", pg1.status === 404 || !pg1.html.includes("Save changes"), `status ${pg1.status}`);
  pg1 = await page(A, `/market/${lst.id}/edit`);
  check("A can open their listing editor", pg1.status === 200 && pg1.html.includes("Save changes"));

  // Saved posts are private
  const [post] = await sql`insert into posts (author_id, body) values (${B.id}, ${"saved by A only " + run}) returning id`;
  await sql`insert into saved_posts (user_id, post_id) values (${A.id}, ${post.id})`;
  check("A's saved page lists the post", (await page(A, "/saved")).html.includes(`saved by A only ${run}`));
  check("C's saved page doesn't", !(await page(C, "/saved")).html.includes(`saved by A only ${run}`));

  // Moderation: hidden from members, visible to moderators
  await sql`insert into reports (reporter_id, target_type, target_id, reason) values (${C.id}, 'post', ${post.id}, ${"test report " + run})`;
  pg1 = await page(A, "/admin/reports");
  check("non-moderator gets 404 on the moderation queue", pg1.status === 404, `status ${pg1.status}`);
  pg1 = await page(M, "/admin/reports");
  check("moderator sees the report", pg1.status === 200 && pg1.html.includes(`test report ${run}`), `status ${pg1.status}`);

  // Feed paging cursor
  pg1 = await page(B, `/feed?before=${encodeURIComponent(new Date(Date.now() + 60_000).toISOString())}`);
  check("feed 'older posts' page renders", pg1.status === 200 && pg1.html.includes("Back to newest"));

  // Blocking
  await sql`insert into blocks (blocker_id, blocked_id) values (${B.id}, ${A.id})`;
  r = await send(A, B, "are you there?");
  check("blocked user cannot message", r.status === 403, `status ${r.status}`);
  thread = await (await api(A, `/api/messages/${B.username}`)).json();
  check("chat reports blocked state", thread.blocked === true);

  // Rate limit
  let limited = false;
  for (let i = 0; i < 32 && !limited; i++) limited = (await send(C, A, `spam ${i}`)).status === 429;
  check("message rate limit kicks in", limited);

  // Input validation
  r = await api(A, `/api/messages/${C.username}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: "", clientId: "nope" }) });
  check("invalid message rejected", r.status === 400);

  // Suspension ends sessions
  await sql`update users set suspended_at = now() where id = ${C.id}`;
  r = await api(C, "/api/badges");
  check("suspended user → 401", r.status === 401);

  // Sign-in lockout (no-JS form post to the login action)
  const pw = randomUUID();
  const bcrypt = (await import("bcryptjs")).default;
  await sql`update users set password_hash = ${await bcrypt.hash(pw, 4)} where id = ${B.id}`;
  const loginHtml = await (await fetch(BASE + "/login")).text();
  const fields = [...loginHtml.matchAll(/name="(\$ACTION[^"]*)"(?: value="([^"]*)")?/g)].map((m) => [m[1], (m[2] ?? "").replaceAll("&quot;", '"')]);
  const tryLogin = async (password) => {
    const f = new FormData();
    for (const [k, v] of fields) f.set(k, v);
    f.set("email", `${B.username}@example.test`); f.set("password", password);
    const res = await fetch(BASE + "/login", { method: "POST", body: f, redirect: "manual", headers: { origin: BASE, "x-forwarded-for": `10.9.${run.length}.1` } });
    return { status: res.status, html: await res.text(), cookie: res.headers.get("set-cookie") ?? "" };
  };
  let lr = await tryLogin(pw);
  check("correct password signs in", lr.status === 303 || lr.cookie.includes("iffy_session"), `status ${lr.status}`);
  for (let i = 0; i < 9; i++) await tryLogin("wrong-" + i);
  lr = await tryLogin("wrong-9");
  check("10th wrong password is still a normal error", lr.html.includes("Wrong email or password"));
  lr = await tryLogin(pw);
  check("after 10 failures even the right password is locked out", lr.html.includes("Too many sign-in attempts") && !lr.cookie.includes("iffy_session"));
  await sql`delete from login_attempts where key = ${"acct:" + B.username + "@example.test"} or key like 'ip:10.9.%'`;

  // Log out everywhere invalidates old tokens
  await sql`update users set session_version = session_version + 1 where id = ${A.id}`;
  r = await api(A, "/api/badges");
  check("revoked session → 401", r.status === 401);
} finally {
  await sql`delete from users where username like ${"t_%_" + run} or username = 'iffytestmod'`;
  await sql.end();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll multi-user checks passed");
process.exit(failed ? 1 : 0);
