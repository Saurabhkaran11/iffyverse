# Go-to-market roadmap — iffyverse

## Positioning
**Target audience (launch):** creators, teachers and builders who want to *see* "what happens next" in a real scene —
physics/STEM educators, safety and robotics tinkerers, short-form video creators.
**Primary use case:** upload a photo, ask a what-if, get a physically plausible video from the PAN 2 world model,
branch it with **What next?**, and share it to the feed or X.
**Why the other modules stay:** the feed is the distribution loop for simulations; messages connect creators;
market and work stay as supporting tools but are not the launch headline.

## Activation & engagement metrics
| Metric | Definition | Event(s) |
|---|---|---|
| Activation | New user finishes a first simulation within 24 h | `signup_completed` → `simulation_completed` |
| Profile completion | Bio or avatar set | `profile_completed` |
| Social loop | Shares a simulation or follows someone in week 1 | `post_created`, `user_followed` |
| Messaging | Starts a conversation | `conversation_started`, `message_sent` |
| Retention | Returns and creates in week 2 / week 4 | any create event |
| Creator / market / work | Creations, listings, projects per active user | `listing_created`, `project_created` |

Implementation note: emit these as server-side structured log lines (`{"event": ..., "userId": <hashed>}`) first; add a
privacy-friendly analytics tool (Plausible/PostHog EU) once there's a privacy policy update and consent banner if needed.
No sensitive personal data in events.

## Launch phases
1. **Private beta (now):** invite 20–50 users from the hackathon audience. Feedback via a pinned feed post + email.
2. **Controlled public launch:** requires the blockers below.
3. **Growth:** templates gallery of what-ifs, public simulation pages (shareable without login), remix chains.

## Launch blockers (owner action)
- [ ] Email provider key + domain → password reset, email verification, notification emails.
- [ ] Sentry DSN → error monitoring.
- [ ] Review Terms/Privacy drafts with counsel (drafts in-app at `/terms`, `/privacy`, `/guidelines`).
- [ ] Support inbox address (replace placeholder on `/guidelines`).
- [ ] Neon: confirm point-in-time restore on the chosen plan; test a restore to a branch once.
- [ ] Set Vercel function region close to Neon (`pdx1`).

## Backups & recovery (documented procedure)
- Database: Neon point-in-time restore → create a branch at the timestamp before the incident, verify, then promote or copy rows back.
- Media: Vercel Blob is durable; deleted users' files are not yet purged (roadmap: purge job).
- Code/config: Git history + Vercel instant rollback (`vercel rollback`).

## Not now (deliberately)
Payments/escrow, group chats, push notifications, post scheduling, creator analytics — after activation and retention are proven.
