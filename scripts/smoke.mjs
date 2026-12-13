// Smoke test against a running server: node scripts/smoke.mjs [baseUrl]
const base = (process.argv[2] ?? process.env.SMOKE_URL ?? "http://localhost:3000").replace(/\/$/, "");

const checks = [
  { path: "/", status: 200, contains: "iffyverse" },
  { path: "/login", status: 200, contains: "Log in" },
  { path: "/signup", status: 200, contains: "Create account" },
  { path: "/feed", status: 307, location: "/login" },
  { path: "/market", status: 307, location: "/login" },
  { path: "/api/health", status: 200, contains: '"db":"ok"' },
  { path: "/manifest.webmanifest", status: 200, contains: "standalone" },
  { path: "/sw.js", status: 200 },
  { path: "/does-not-exist", status: 404 },
  { path: "/api/studio/generate", method: "POST", status: 401 },
];

let failed = 0;
for (const c of checks) {
  const res = await fetch(base + c.path, {
    method: c.method ?? "GET",
    redirect: "manual",
    headers: c.method === "POST" ? { "content-type": "application/json" } : {},
    body: c.method === "POST" ? "{}" : undefined,
  });
  const body = c.contains ? await res.text() : "";
  const problems = [];
  if (res.status !== c.status) problems.push(`status ${res.status}, expected ${c.status}`);
  if (c.contains && !body.includes(c.contains)) problems.push(`missing "${c.contains}"`);
  if (c.location && !(res.headers.get("location") ?? "").includes(c.location)) problems.push(`redirect to ${res.headers.get("location")}`);
  console.log(`${problems.length ? "✗" : "✓"} ${c.method ?? "GET"} ${c.path}${problems.length ? "  " + problems.join("; ") : ""}`);
  if (problems.length) failed++;
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll smoke checks passed");
process.exit(failed ? 1 : 0);
