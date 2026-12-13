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

  // Log out everywhere invalidates old tokens
  await sql`update users set session_version = session_version + 1 where id = ${A.id}`;
  r = await api(A, "/api/badges");
  check("revoked session → 401", r.status === 401);
} finally {
  await sql`delete from users where username like ${"t_%_" + run}`;
  await sql.end();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll multi-user checks passed");
process.exit(failed ? 1 : 0);
