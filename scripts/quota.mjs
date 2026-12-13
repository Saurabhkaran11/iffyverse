// Spending-cap checks. LOCAL only: needs the dev server on :3001 and the local database.
// Usage: node scripts/quota.mjs [path-to-png]
import { readFileSync } from "node:fs";
import { SignJWT } from "jose";
import pg from "postgres";

const BASE = process.env.BASE_URL ?? "http://localhost:3001";
const env = Object.fromEntries(
  readFileSync(".env", "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]),
);
if (!/localhost|127\.0\.0\.1/.test(env.DATABASE_URL) || !/localhost|127\.0\.0\.1/.test(BASE)) throw new Error("Refusing to run: local database and server only.");

const sql = pg(env.DATABASE_URL);
const [me] = await sql`select id, session_version from users where username = 'e2etester'`;
const [other] = await sql`select id from users where id <> ${me.id} limit 1`;
const [universe] = await sql`select id from universes where owner_id = ${me.id} limit 1`;
if (!me || !other || !universe) throw new Error("Need the e2etester user with a universe, plus one other user.");
const token = await new SignJWT({ sub: me.id, sv: me.session_version }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(env.AUTH_SECRET));
// A 1x1 PNG is enough for the mock worker; pass a real frame as argv[2] to override.
const png = process.argv[2] ? readFileSync(process.argv[2]) : Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const before = new Date();
let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : "  " + detail}`); if (!ok) failed++; };
const clear = () => sql`delete from ai_usage where kind = 'simulation'`;
const fill = (userId, n, ago) => sql`insert into ai_usage (user_id, kind, created_at) select ${userId}, 'simulation', now() - ${ago}::interval from generate_series(1, ${n})`;
const count = async () => (await sql`select count(*)::int as n from ai_usage where kind = 'simulation' and user_id = ${me.id}`)[0].n;
async function simulate({ withImage = true } = {}) {
  const form = new FormData();
  form.set("universeId", universe.id);
  form.set("whatIf", "the ball rolls off the table");
  form.set("seconds", "5");
  if (withImage) form.set("image", new Blob([png], { type: "image/png" }), "frame.png");
  const res = await fetch(`${BASE}/api/simulations`, { method: "POST", body: form, headers: { cookie: `iffy_session=${token}` } });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

try {
  await clear();
  let r = await simulate({ withImage: false });
  check("invalid request is rejected for free (no usage recorded)", r.status === 400 && (await count()) === 0, JSON.stringify(r));

  r = await simulate();
  check("a valid request starts and records one usage row", r.status === 201 && (await count()) === 1, JSON.stringify(r));

  await clear(); await fill(me.id, 10, "5 minutes");
  r = await simulate();
  check("hourly cap → 429", r.status === 429 && /per hour/.test(r.body.error), JSON.stringify(r));

  await clear(); await fill(me.id, 30, "2 hours");
  r = await simulate();
  check("daily cap → 429", r.status === 429 && /for today/.test(r.body.error), JSON.stringify(r));

  await clear(); await fill(me.id, 30, "25 hours");
  r = await simulate();
  check("usage older than 24 hours no longer counts", r.status === 201, JSON.stringify(r));

  await clear(); await fill(other.id, 300, "2 hours");
  r = await simulate();
  check("site-wide cap → 503 for everyone", r.status === 503 && /capacity/.test(r.body.error), JSON.stringify(r));

  await clear(); await fill(me.id, 9, "5 minutes");
  const burst = await Promise.all([simulate(), simulate(), simulate(), simulate()]);
  const ok = burst.filter((x) => x.status === 201).length;
  check("4 parallel requests with 1 slot left → exactly 1 succeeds", ok === 1 && burst.filter((x) => x.status === 429).length === 3, burst.map((x) => x.status).join(","));
} finally {
  await clear();
  await sql`delete from simulations where owner_id = ${me.id} and created_at >= ${before} and what_if = 'the ball rolls off the table'`;
  await sql.end();
}
console.log(failed ? `\n${failed} quota check(s) failed` : "\nAll quota checks passed");
process.exit(failed ? 1 : 0);
