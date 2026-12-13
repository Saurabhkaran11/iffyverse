# Technical audit — iffyverse

## Architecture
| Layer | Choice | Assessment |
|---|---|---|
| Framework | Next.js 16 App Router, React 19, TypeScript strict | Good fit. Server components for reads, server actions for writes, route handlers for JSON/streaming. |
| Styling | Tailwind 4 with `@utility` classes (`btn-*`, `card`, `input`, `label`) | Consistent, small design system already in `globals.css` + `components/ui.tsx`. |
| Data | Postgres via Drizzle ORM, SQL migrations in `drizzle/`, applied on deploy (`vercel-build`) | Good. All queries parameterised. Migrations are additive. |
| Auth | Own implementation: bcrypt + HS256 JWT in an httpOnly, SameSite=Lax cookie; Google OAuth | Simple and sound; lacks revocation and rate limiting (fixed — see changelog). No Supabase in this project, so RLS does not apply; authorization is enforced in server code. |
| Storage | Vercel Blob in production, local disk in dev/Docker (`lib/storage.ts`) | Good. Uploads are typed and size-limited. |
| AI | Anthropic SDK `claude-opus-5-5` (structured outputs, streaming); Reactor FastPAN2 via REST | Good: server-only keys, hourly per-user caps, refusal handling. |
| Realtime | Polling (`AutoRefresh`, 8 s `router.refresh()`) | Works on serverless but heavy (re-renders whole page). Replaced for messages with a cursor-based JSON endpoint. |
| Hosting | Vercel (fluid compute) + Neon Postgres (pdx1) + Vercel Blob | Fine for launch scale. Region mismatch (Neon pdx1 vs functions default iad1) adds latency — set the function region to `pdx1`/`sfo1`. |
| CI | GitHub Actions: lint, typecheck, build, smoke | Good baseline; add multi-user tests (done: `scripts/multiuser.mjs`). |

## Data model (14 tables before this work)
users, follows, posts, likes, comments, universes, creations, simulations, listings, messages, projects,
project_members, tasks, notes. Foreign keys cascade on user deletion; composite PKs prevent duplicate likes/follows/members.

Gaps: no notifications, blocks, reports, login attempts or session versioning. Indexes exist on the main feed/list
paths; messages had only a sender/recipient index (fine).

## Performance
- Feed: one query with correlated count subqueries + one comments query (no N+1). Capped at 50 rows — needs cursor pagination later.
- Messages: previously re-rendered the entire app layout every 8 s per open tab. New endpoint returns only new rows after a cursor.
- Images: `<img>` with remote https links (no optimisation). Acceptable for launch; move to uploads + `next/image` later.
- Bundle: small; no heavy client libraries.

## Reliability & operations
- ✅ `/api/health` checks the database. ✅ `error.tsx`, `not-found.tsx`.
- ❌ Structured logs/error monitoring (console only — Vercel captures them). ❌ Documented backups → Neon has point-in-time restore on its plans; documented in GO_TO_MARKET_ROADMAP.
- ✅ Environment separation: Vercel Production vs Development env vars; local `.env`.

## Realtime decision (ADR)
Push providers need new credentials, and Neon's pooled connections don't support `LISTEN/NOTIFY`. For launch,
messaging and notifications use **short polling of small JSON endpoints with a `since` cursor** (2–4 s while the tab
is visible, paused when hidden). Messages are written to Postgres first (durable), ordered by `(created_at, id)`, and
sent with a client-generated id so retries never duplicate. This meets the reliability requirements (durability,
ordering, dedupe, reconnection, cleanup) at a small cost in latency. Upgrade path: publish the same events to
Pusher/Ably/Supabase Realtime and keep the endpoints as the catch-up path.
