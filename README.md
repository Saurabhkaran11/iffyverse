# iffyverse

**Hackathon submission:** [links](docs/hackathon/LINKS.md) · [demo video (2:40)](https://iffyverse.vercel.app/video/iffyverse-hackathon-demo.mp4) · [live app](https://iffyverse.vercel.app)

One app for your people, ideas, deals and work. iffyverse combines four products under a single account:

| Module | What you can do |
|---|---|
| **Community** | Post updates (text and images), follow people, like and comment, search members, public profiles |
| **AI Studio** | Create "universes", then run the **What-if Simulator**: upload a starting image, ask "what if…", and IFM's [PAN 2](https://ifm.ai/pan/) world model simulates what happens next as a 5–20 second video. Claude turns your question into PAN 2's structured caption, and you can share results to the feed or post them on X. A story writer has Claude write stories, characters, places, ideas and poems that stay consistent with the universe |
| **Marketplace** | List items or services with price, category and photo, search and filter, mark as sold, message sellers |
| **Messages** | One-to-one chats with unread badges, linked to the listing they're about |
| **Workspace** | Projects with a drag-and-drop task board (to do / in progress / done), assignees, due dates, shared notes and team members |

It runs in any browser and is **installable as an app** (PWA) on iPhone, Android, Windows and macOS, with an offline fallback page.

## Tech stack

- [Next.js 16](https://nextjs.org) (App Router, Server Actions) + React 19 + TypeScript
- Tailwind CSS 4
- PostgreSQL via [Drizzle ORM](https://orm.drizzle.team)
- Auth: email/password (bcrypt, signed HTTP-only JWT cookie) and optional Google sign-in ([Arctic](https://arcticjs.dev))
- AI: [Claude](https://www.anthropic.com) via the official `@anthropic-ai/sdk` (model `claude-opus-5-5`, streaming and structured outputs, with server-side refusal fallback)
- World model: IFM [PAN 2 / FastPAN2](https://ifm.ai/pan/), hosted on [Reactor](https://reactor.inc) or self-hosted with the GPU worker in [`pan-worker/`](pan-worker/README.md)
- File storage: [Vercel Blob](https://vercel.com/docs/storage/vercel-blob) in production, local disk otherwise

## Quick start (hackathon checklist)

1. **Run it:** follow [Run it locally](#run-it-locally) below. Five commands, and you're on http://localhost:3000.
2. **Turn on Claude:** add `ANTHROPIC_API_KEY` to `.env` ([how](#getting-each-key)).
3. **Turn on PAN 2:** add `REACTOR_API_KEY` to `.env` ([how](#getting-each-key)), restart, and check that Studio shows **PAN 2 connected**.
4. **Try it:** Studio → create a universe → upload a photo → "what if…" → **Simulate**. If something fails, see [Troubleshooting](#troubleshooting).
5. **Submit:** the project description, deck outline, demo-video script and post drafts are in [`docs/hackathon/SUBMISSION.md`](docs/hackathon/SUBMISSION.md).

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

Copy `.env.example` to `.env` and fill it in. Only the first two are required: every optional key turns on one feature, and the app tells you in the UI when a feature is off.

| Variable | Required | What it turns on |
|---|---|---|
| `DATABASE_URL` | **yes** | Postgres connection string |
| `AUTH_SECRET` | **yes** | Signs login sessions. Generate: `openssl rand -base64 32` |
| `APP_URL` | in production | Public URL, e.g. `https://iffyverse.vercel.app` (used for Google redirects) |
| `ANTHROPIC_API_KEY` | recommended | Claude: the story writer, and turning "what if" questions into PAN 2 captions. Without it, the simulator uses a basic template caption |
| `REACTOR_API_KEY` | for real videos | Hosted FastPAN2 on [Reactor](https://reactor.inc), IFM's model-serving partner. Without it (or a worker below) the simulator runs in **demo mode** (plans the simulation, no video) |
| `REACTOR_MODEL` | no | Reactor model name. Defaults to `reactor/fast-pan2` |
| `PAN2_API_URL` / `PAN2_API_TOKEN` | alternative | Your own PAN 2 GPU worker (`pan-worker/`). Used only when `REACTOR_API_KEY` is not set |
| `BLOB_READ_WRITE_TOKEN` | on Vercel | Stores uploaded images and videos. Without it files go to local disk (`UPLOAD_DIR`, default `.data/uploads`), which is fine locally and on Docker but not on Vercel |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | no | "Continue with Google" |
| `AI_HOURLY_LIMIT` / `SIM_HOURLY_LIMIT` | no | Per-user hourly caps for story generations (default 20) and simulations (default 10) |

### Getting each key

**`ANTHROPIC_API_KEY`** (Claude)
1. Sign in at [console.anthropic.com](https://console.anthropic.com) and add billing credit.
2. Go to *Settings → API Keys → Create Key* and copy it (it starts with `sk-ant-`).
3. Put it in `.env` as `ANTHROPIC_API_KEY=...`.

**`REACTOR_API_KEY`** (hosted PAN 2, recommended)
1. Get a Reactor API key (it starts with `rk_`) from your [Reactor dashboard](https://reactor.inc/dashboard). Hackathon participants get free Reactor credits for PAN 2 and FastPAN2 from the organizers.
2. Put it in `.env` as `REACTOR_API_KEY=...` and restart the app. The Studio badge changes to "PAN 2 connected". The model defaults to `reactor/fast-pan2`.
3. Run one simulation. If Reactor rejects it, the app shows Reactor's error; see [Troubleshooting](#troubleshooting).

How it works ([FastPAN2 docs on Reactor](https://docs.reactor.inc/preview/fast-pan2-8q4x2m/overview)):
- The starting photo is uploaded (`POST /files`, then a `PUT` to the signed URL) and sent as `starting_frame`, so it becomes the clip's first frame (scaled and centre-cropped to 1248×704, 16:9).
- **With `ANTHROPIC_API_KEY`:** Claude looks at the photo and writes PAN 2's structured caption (the seven-key format from the prompt guide). The app checks its timing and format and sends it with `prompt_mode: "raw"`.
- **Without it:** the app sends the plain what-if with `prompt_mode: "rewrite"`, and FastPAN2's built-in rewriter, which also looks at the photo, writes the caption.
- The app polls `GET /generations/{id}`, downloads `output.mp4`, and reads `result.json` to show the caption the clip was actually generated from in "Show simulation plan".
- Clips are 5–20 whole seconds at 24 fps. The key never leaves the server.

**`PAN2_API_URL` / `PAN2_API_TOKEN`** (self-hosted PAN 2, alternative)
PAN 2 is also open-weight, so you can run it yourself with the worker in [`pan-worker/`](pan-worker/README.md):
1. **Try it without a GPU first:** start the worker with the mock backend (instructions in `pan-worker/README.md`), then set `PAN2_API_URL=http://localhost:8000` and `PAN2_API_TOKEN=` to whatever token you started it with. The full flow works, with a placeholder video.
2. **Real model:** on a Blackwell GPU machine (B200, GB200 or B300; hackathon organizers may provide one), install the worker with `fastvideo`, generate a token with `openssl rand -hex 24`, and start it. The first start downloads `IFM/FastPAN2` from Hugging Face.
3. Expose the worker over HTTPS (a reverse proxy, or a tunnel such as Cloudflare Tunnel or ngrok), then set `PAN2_API_URL` to that address and `PAN2_API_TOKEN` to the same token.
4. Hosted FastPAN2 on Reactor is supported directly (above). Any other hosted endpoint can be connected by matching the worker API in `pan-worker/README.md`.

**`BLOB_READ_WRITE_TOKEN`** (Vercel Blob)
In your Vercel project, go to *Storage → Create → Blob* and connect it to the project. Vercel adds the variable automatically.

**`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`**
In [Google Cloud Console](https://console.cloud.google.com) → *APIs & Services → Credentials → Create credentials → OAuth client ID* (type: Web application). Add `http://localhost:3000/api/auth/google/callback` and `https://YOUR-DOMAIN/api/auth/google/callback` as authorized redirect URIs, and copy the client ID and secret.

**`DATABASE_URL`**
Locally: `postgres://localhost:5432/iffyverse` after `createdb iffyverse`. Hosted: copy the connection string from Neon, Supabase or Vercel Storage.

Never commit `.env`. It's in `.gitignore`. On Vercel, add the same variables under *Project → Settings → Environment Variables*.

## Deploy to Vercel

1. **Database:** create a Postgres database. In Vercel, go to *Storage → Create → Neon Postgres*; or use Neon, Supabase or any other host. Copy its connection string.
2. **Import the repo:** in Vercel, choose *Add New → Project* and import `Saurabhkaran11/iffyverse`. Private repos work once you grant Vercel access.
3. **Environment variables:** add `DATABASE_URL`, `AUTH_SECRET`, `APP_URL` (your Vercel URL), connect a Blob store (adds `BLOB_READ_WRITE_TOKEN`), and optionally `ANTHROPIC_API_KEY`, `REACTOR_API_KEY` and the Google keys.
4. **Deploy.** The `vercel-build` script runs database migrations automatically before building.
5. **Google sign-in (optional):** in Google Cloud Console → *APIs & Services → Credentials*, create an OAuth client (Web), and add `https://YOUR-DOMAIN/api/auth/google/callback` as an authorized redirect URI.

## Self-host with Docker

```bash
docker compose up -d db                     # just Postgres, for local development
AUTH_SECRET=$(openssl rand -base64 32) docker compose --profile app up --build   # app + database
```

The image applies migrations on start and exposes a health check at `/api/health`. Uploaded images and rendered videos are kept in the `uploads` volume (`/data/uploads`). Pass the optional keys the same way as `AUTH_SECRET`, for example `ANTHROPIC_API_KEY=... REACTOR_API_KEY=... docker compose --profile app up --build`. It runs on any Docker host (Fly.io, Railway, Render, a VPS).

## Troubleshooting

| What you see | Why, and the fix |
|---|---|
| Studio shows **Demo mode** | No PAN 2 backend is set. Add `REACTOR_API_KEY` (or `PAN2_API_URL`) to `.env` and **restart** the server; `.env` is read only at startup. |
| "Reactor generation failed (404)" mentioning the model | Remove `REACTOR_MODEL` from `.env` to use the default `reactor/fast-pan2`, or check your account has FastPAN2 access. |
| "Reactor generation failed (400): … `invalid_input` / over 1536 tokens" | The caption was too long. Shorten the what-if or pick fewer seconds. Without Claude, the app sends a short prompt and this shouldn't happen. |
| "Reactor generation failed (402)" | Payment or credits problem on the Reactor account. |
| "Reactor generation failed (429)" | Rate limit (10 generations a minute by default). Wait a moment and try again. |
| "Reactor generation failed (401)" | The key is wrong, revoked, or has a space or quote around it in `.env`. |
| "Reactor is unreachable" / "The PAN 2 worker is unreachable" | Network problem, or the worker isn't running. Check the URL in the message. |
| A simulation shows **Failed: The Reactor account is out of credits** | Top up the Reactor account or ask the organizers for more credits. |
| **Blocked by safety filter** | Reactor's or IFM's safety filter rejected the prompt or the video. Rephrase the what-if. |
| Simulation plan is always a plain two-step template | `ANTHROPIC_API_KEY` isn't set, so Claude isn't writing the PAN 2 caption. |
| "You've reached the limit of N simulations per hour" | Per-user cap. Raise `SIM_HOURLY_LIMIT` (or `AI_HOURLY_LIMIT` for the story writer). |
| Uploaded files disappear after deploying to Vercel | Vercel's disk isn't persistent. Connect a Vercel Blob store (`BLOB_READ_WRITE_TOKEN`). |
| "Continue with Google" button is missing | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` aren't set. |
| `npm run db:migrate` fails to connect | Postgres isn't running or `DATABASE_URL` is wrong. Start it: on a Mac with Homebrew, `brew services start postgresql@14` (use the version you installed), or `docker compose up -d db`. |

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
    (auth)/              login and signup
    (app)/               signed-in area: feed, explore, u/[username], studio, market, messages, work, settings
    actions/             server actions per module (auth, social, studio, market, work)
    api/
      simulations/       start a PAN 2 simulation (POST) and poll its status (GET /[id])
      studio/generate/   streaming Claude story writer
      files/[name]/      serves locally stored uploads and videos (with range requests)
      auth/google/       Google OAuth
      health/            health check
    manifest.ts          PWA manifest
  components/            UI components (simulator.tsx is the What-if Simulator)
  db/                    Drizzle schema and client
  lib/
    pan2.ts              PAN 2 backends: Reactor (hosted) and the self-hosted worker
    caption.ts           Claude writes PAN 2's structured caption from the image and the what-if
    simulations.ts       status refresh and video download for simulations
    storage.ts           Vercel Blob or local-disk file storage
    ai.ts, auth.ts, …    Claude client, sessions and helpers
pan-worker/              optional self-hosted FastPAN2 service (FastAPI + FastVideo, mock mode for testing)
docs/hackathon/          submission kit: description, deck outline, demo script, post drafts
public/                  icons, service worker, offline page
drizzle/                 SQL migrations
scripts/                 seed data, smoke tests, Docker migration runner
```
