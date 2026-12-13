# iffyverse

One app for your people, ideas, deals and work. iffyverse combines four products under a single account:

| Module | What you can do |
|---|---|
| **Community** | Post updates (text and images), follow people, like and comment, search members, public profiles |
| **AI Studio** | Create fictional "universes" and have Claude write stories, characters, places, idea lists and poems that stay consistent with what's already in that universe. Output streams live and is saved automatically |
| **Marketplace** | List items or services with price, category and photo, search and filter, mark as sold, message sellers |
| **Messages** | One-to-one chats with unread badges, linked to the listing they're about |
| **Workspace** | Projects with a drag-and-drop task board (to do / in progress / done), assignees, due dates, shared notes and team members |

It runs in any browser and is **installable as an app** (PWA) on iPhone, Android, Windows and macOS, with an offline fallback page.

## Tech stack

- [Next.js 16](https://nextjs.org) (App Router, Server Actions) + React 19 + TypeScript
- Tailwind CSS 4
- PostgreSQL via [Drizzle ORM](https://orm.drizzle.team)
- Auth: email/password (bcrypt, signed HTTP-only JWT cookie) and optional Google sign-in ([Arctic](https://arcticjs.dev))
- AI: [Claude](https://www.anthropic.com) via the official `@anthropic-ai/sdk` (model `claude-opus-5-5`, streaming, with server-side refusal fallback)

## Run it locally

Requirements: Node.js 20+ and PostgreSQL 14+.

```bash
git clone https://github.com/Saurabhkaran11/iffyverse.git
cd iffyverse
npm install
cp .env.example .env          # then edit the values
createdb iffyverse            # or point DATABASE_URL at any Postgres
npm run db:migrate            # create the tables
npm run seed                  # optional: demo users and content
npm run dev                   # http://localhost:3000
```

Demo accounts from `npm run seed`: `maya`, `leo`, `zara`, all with password `demo-pass-1234`.

### Environment variables

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string |
| `AUTH_SECRET` | yes | Long random string for signing sessions: `openssl rand -base64 32` |
| `APP_URL` | yes in production | Public URL, e.g. `https://iffyverse.vercel.app` (used for Google redirects) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | no | Turns on "Continue with Google". Redirect URI: `${APP_URL}/api/auth/google/callback` |
| `ANTHROPIC_API_KEY` | no | Turns on AI Studio generation. Without it, the rest of the app works and Studio shows a notice |
| `AI_HOURLY_LIMIT` | no | Max AI generations per user per hour (default 20) |

## Deploy to Vercel

1. **Database:** create a Postgres database. In Vercel, go to *Storage → Create → Neon Postgres*; or use Neon, Supabase or any other host. Copy its connection string.
2. **Import the repo:** in Vercel, choose *Add New → Project* and import `Saurabhkaran11/iffyverse`. Private repos work once you grant Vercel access.
3. **Environment variables:** add `DATABASE_URL`, `AUTH_SECRET`, `APP_URL` (your Vercel URL), and optionally the Google and Anthropic keys.
4. **Deploy.** The `vercel-build` script runs database migrations automatically before building.
5. **Google sign-in (optional):** in Google Cloud Console → *APIs & Services → Credentials*, create an OAuth client (Web), and add `https://YOUR-DOMAIN/api/auth/google/callback` as an authorized redirect URI.

## Self-host with Docker

```bash
docker compose up -d db                     # just Postgres, for local development
AUTH_SECRET=$(openssl rand -base64 32) docker compose --profile app up --build   # app + database
```

The image applies migrations on start and exposes a health check at `/api/health`. It runs on any Docker host (Fly.io, Railway, Render, a VPS).

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request: lint, type-check, migrations and seed against a Postgres service, production build, then a smoke test (`npm run smoke`) against the running server.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run db:generate` | Create a new migration after editing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run seed` | Insert demo data |
| `npm run typecheck` / `npm run lint` | Static checks |
| `npm run smoke` | Smoke-test a running server (default `http://localhost:3000`) |

## Project structure

```
src/
  app/
    (auth)/          login and signup
    (app)/           signed-in area: feed, explore, u/[username], studio, market, messages, work, settings
    actions/         server actions per module (auth, social, studio, market, work)
    api/             Google OAuth routes and the streaming AI endpoint
    manifest.ts      PWA manifest
  components/        UI components
  db/                Drizzle schema and client
  lib/               auth, AI, queries and helpers
public/              icons, service worker, offline page
drizzle/             SQL migrations
scripts/seed.ts      demo data
```
