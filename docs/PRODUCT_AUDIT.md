# Product audit — iffyverse

Audited 2026-12-13 against commit `What next?` (production: https://iffyverse.vercel.app).
Method: every route was read end to end (page → server action / API route → database). Features marked
**Working** were exercised on the live site or by an automated test; nothing is marked working because a button exists.

Legend: ✅ working & verified · 🟡 partial · ❌ missing · ⚠️ problem

## Summary

iffyverse is a small (≈4.5k lines), coherent Next.js app with five real modules backed by Postgres.
The strongest part is the **Studio PAN 2 What-if Simulator** (real FastPAN2 video, Claude-written plans,
continue-from-last-frame chains). The social, market and work modules persist correctly and enforce ownership,
but each is a "version 1": the gaps that block a public launch are **notifications, live messaging, safety tools
(block/report/moderation), password reset, email verification and legal pages**.

## Page by page

### Landing `/`
- ✅ Value proposition, sign-up/log-in CTAs, redirects signed-in users to `/feed`.
- ⚠️ Copy sells four equal modules; the differentiator (PAN 2 simulator) is not mentioned.
- ❌ No links to Terms, Privacy, Community guidelines or support contact.

### Auth `/login`, `/signup`, Google OAuth
- ✅ Email + password sign-up (bcrypt), login by email or username, Google sign-in (when configured), logout.
- ✅ Username uniqueness enforced by a DB unique index and checked on sign-up and profile edit.
- ❌ Password reset / account recovery. ❌ Email verification. (Both need an email provider — see blockers.)
- ⚠️ No brute-force protection on login. ⚠️ Logout only clears this device's cookie; a stolen cookie stays valid 30 days.
- ❌ Onboarding: new users land on an empty feed with no guidance.

### Feed `/feed`
- ✅ Create post (text + optional https image link), delete own post, like/unlike (no duplicates: composite PK),
  comment, delete own comment. Feed = own posts + people you follow, newest first.
- 🟡 Max 50 posts, no pagination. 🟡 Images are links only (no upload). ❌ Edit post, replies, save, share, mentions.
- ❌ Report post. ❌ Moderation.

### Explore `/explore`
- ✅ Search people by name/username (parameterised `ilike`), suggested people.
- ❌ Post search, trending, categories.

### Profiles `/u/[username]`
- ✅ Name, username, bio, avatar link, follower/following/post counts, follow/unfollow, message button, posts.
- ❌ Block, report, visibility settings, avatar upload.

### Messages `/messages`, `/messages/[username]`
- ✅ One-to-one messages persist; conversation list with unread counts; marks read on open; nav unread badge.
- 🟡 "Live" updates are a full page refresh every 8 s. No sent/seen state, no retry, no dedupe of double-submits.
- ❌ Block, report, typing indicator, presence, groups, attachments, rate limit.

### Studio `/studio`, `/studio/[id]`
- ✅ Universes (create/delete). ✅ Claude story/character/place/ideas/poem writer (streaming, hourly cap).
- ✅ PAN 2 What-if Simulator: photo → browser crop to 1248×704 → Claude 7-key caption → Reactor FastPAN2 →
  video stored → plan shown → Share to feed / Post on X / Download → **What next?** continues from the last frame.
- 🟡 No drafts/media library/analytics (not needed for the product direction yet).

### Market `/market`, `/market/new`, `/market/[id]`
- ✅ Create listing, categories, search, mark sold, delete own listing, message seller.
- 🟡 Image by link only. ❌ Edit listing, sorting, favourites, report listing. No payments (intentional — see roadmap).

### Work `/work`, `/work/[id]`
- ✅ Projects, owner adds/removes members, members leave, task board (todo/doing/done, assignee limited to members),
  shared notes. Access control checked server-side on every action (`getProjectAccess`).
- ❌ Invitations (members are added without consent), roles beyond owner/member, activity history.

### Settings `/settings`
- ✅ Edit profile, install PWA, logout, delete account (confirmation dialog; cascades in the database).
- ❌ Data export, notification preferences, "log out everywhere", change password.

### Cross-cutting
- ✅ Responsive layout (side nav ≥ md, bottom nav on mobile), PWA, dark mode, error and 404 pages.
- 🟡 Empty states exist on most lists; few loading skeletons; no toasts (success shown inline).
- ❌ Notifications. ❌ Legal pages. ❌ Analytics events.

## Blockers needing the owner (cannot be done honestly without credentials)
| Feature | Needs |
|---|---|
| Password reset, email verification, email notifications | An email provider (e.g. Resend/Postmark) API key + verified sending domain |
| True push real-time (WebSockets) | A realtime provider (Pusher/Ably/Supabase Realtime) — current design uses short polling, see TECHNICAL_AUDIT |
| Error monitoring | A Sentry (or similar) DSN |
| Payments | A Stripe account; out of scope until the core loop is proven |
