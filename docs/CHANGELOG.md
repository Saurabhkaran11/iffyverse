# Implementation changelog

## Demo video and demo data (Dec 13 2026)

- `docs/hackathon/demo/`: the 2:40 submission video and a 30-second cut, with a README on what the footage is.
- `npm run demo:seed`, `demo:cleanup`, `demo:check`, `demo:assets`: a repeatable, removable network of 18 fictional creators with connected posts, comments, listings, chats, projects and notifications. See `docs/DEMO_DATA.md`. Local by default; refuses a remote database unless told otherwise. No schema change.
- `public/demo/`: 20 illustrations and 18 avatars drawn by a script (no third-party or AI-generated images).

## Multi-scene videos and capability matrix (Dec 13 2026)

- **Multi-scene video**: in the Simulator, open "Make it a multi-scene video" and write what happens next, one scene per line (up to 5 follow-ups). Scenes run one after another by themselves; each starts from the last frame PAN 2 returned for the scene before, so continuity is real. Every scene reserves one simulation from the user's quota through the same `/api/simulations` route, so the spending caps apply unchanged.
- **Sequence player**: any chain of two or more finished clips gets "Play all N scenes", which plays the original clips back to back with a scene list. No re-encoding; a single-file export is not built yet.
- The queue runs in the browser tab. Closing the tab stops later scenes from starting (already-started scenes still finish); "What next?" can continue the chain later.
- Multi-scene is only offered when the PAN 2 backend returns last frames (Reactor). The self-hosted worker does not, so the option is hidden there.
- `docs/CAPABILITY_MATRIX.md`: what the available models can and cannot do, and which parts of the "AI Creative Universe" brief are implemented, planned or unsupported.
- Fixed wrong counts on Studio universe cards (simulations, stories, cover), Work project cards (tasks, members) and "Creators to follow" (post counts, follow and block filters). Correlated subqueries compared against the wrong `id` column.

## Spending caps and light theme (Dec 13 2026)

- Spending caps: per-user hourly and rolling-24h limits plus a site-wide daily cap for PAN 2 simulations and Claude creations (`src/lib/quota.ts`, table `ai_usage`, migration 0005). Requests are reserved before the provider call; outages are refunded. Studio shows simulations left; the admin page shows 24h usage. Test: `node scripts/quota.mjs` (local only).
- Light theme: token swap under `html[data-theme="light"]`, toggle in the sidebar, mobile header, landing and sign-in pages, and Settings → Appearance (Light / Dark / Match device). Default stays dark.

## Visual redesign (Dec 13 2026)

- New dark "midnight" identity: violet primary, cyan secondary, blush accents; centralized tokens in `globals.css` (see `docs/DESIGN_SYSTEM.md`).
- New logo, app shell, sidebar, mobile header and bottom nav (Studio pill).
- Feed: welcome hero, "Now playing" clip rail, creators-to-follow rail, richer post cards with share and overflow menu.
- Explore: search hero, type filters, featured creators, masonry media grid with in-place viewer.
- Studio: hero, large drag-and-drop upload, honest planning/rendering states, universe cards with cover frames.
- Market: hero, category chips, cinematic listing cards with price badges; restyled listing detail.
- Profiles: cover, larger avatar, stats, Posts / Clips & photos tabs, actions in an overflow menu.
- Messages: unread highlighting, gradient bubbles, animated typing indicator.
- Notifications: All / Social / Messages / Work filters and type icons.
- Work: gradient progress bar and collaborator avatars.
- Landing, auth and legal pages restyled. Violet link text raised to WCAG AA contrast.
- No routes, APIs, data or features removed. No new dependencies.

## 2026-12-13 — second pass: moderation, richer chat, feed/market/work features

### Moderation
- `/admin/reports` moderation queue (only usernames listed in `ADMIN_USERNAMES`; everyone else gets 404): Dismiss, Remove content (closes every report on that item), Suspend author (signs them out everywhere; sign-in refused), Lift suspension. Every action writes an audit log line.

### Messaging
- "… is typing" indicator (heartbeat at most every 3 s, shown for 6 s; never across a block).
- Online / Last seen above the chat. Reciprocal privacy setting in Settings → Online status.
- Photo messages: resized in the browser to ≤1600 px JPEG (strips location metadata), server accepts JPEG/PNG/WebP ≤4 MB only.

### Feed, Market, Work
- Feed: "Older posts" paging (20 per page), edit your own posts (marked "edited"), private Saved posts page.
- Market: sort by newest/price, edit your own listing, ♥ Save listings + Saved filter.
- Work: adding a member now sends an invitation; they Accept/Decline on /work; owners see pending invites and can cancel.

### Fixes
- Sign-in lockout counted the account and network-address rows together (locked after 5 failures, and could lock a shared network). Now 10 per account and 50 per network address, counted separately.

### Tests
- `npm run test:multiuser`: now 44 checks (typing, presence privacy, photo validation, invitations, listing edit access, saved privacy, moderation access, suspension, sign-in lockout). Start the server with `ADMIN_USERNAMES=iffytestmod` for the moderation checks.
- Browser-checked locally: accept invitation, edit + save a post, sorting, live typing indicator and live photo message.

### Database migration 0004 (additive only)
- New tables `saved_posts`, `listing_favorites`, `typing`, `project_invites`; new columns `users.suspended_at/last_seen_at/show_presence`, `posts.edited_at`, `messages.image_url`; enum value `project_invite`.

### Still not done
1. Password reset, email verification, notification emails — need an email provider key and sending domain.
2. Error monitoring — needs a Sentry DSN.
3. Group chats; replies on posts; push-based (instant) delivery — needs a realtime provider for best results.
4. Playwright browser suite in CI; nonce-based CSP.

## 2026-12-13 — launch hardening pass

### Studio
- Photos of any size are cropped/scaled to PAN 2's 1248×704 frame in the browser; the preview is the exact first frame.
- Real-world example what-ifs grouped by use case; length guidance; default 8 s.
- **What next?** continues a finished simulation from its last frame (FastPAN2 `last_frame.png`). Ownership, universe and status checked server-side.

### Security (see SECURITY_AUDIT.md)
- Login lockout: 10 failed attempts per account or IP in 15 minutes (`login_attempts`). *Implemented; covered by code review, not by an automated test.*
- Session revocation: `users.session_version` in the JWT; **Settings → Log out everywhere**.
- Generic login error (no account/provider enumeration).
- Rate limits: posts 20/h, comments 60/h, messages 30/min.
- UUID validation on every id passed to a server action.
- Block (stops messages, comments and follows both ways; removes follows) and Report (post, comment, message, listing, user) with a moderation queue table (`reports`).
- Audit log lines for account deletion, log out everywhere and reports.

### Messaging
- New `/api/messages/[username]` (GET with `after`/`before` cursor, POST with client id). Live updates by polling every 3 s while visible, catch-up on focus/online, idempotent retries, failed-send Retry/Discard, Sent/Seen receipts, older-history paging, blocked state, offline banner.

### Notifications
- `notifications` table; created on follow, like, comment, message, project member added (deduplicated within 24 h, never to yourself).
- `/notifications` centre, mark all read, open-marks-read, live unread badges in side nav, bottom nav and mobile bell (one shared poller).

### Accounts & GTM
- **Download my data** (JSON export of own data). Terms, Privacy, Community guidelines pages; consent line on auth pages; legal footer.
- Landing page leads with the What-if Simulator. Feed "Get started" onboarding card.
- Privacy-conscious product events as structured logs: signup_completed, profile_completed, post_created, user_followed, conversation_started, message_sent, listing_created, project_created.

### Tests
- `npm run test:multiuser` — 21 checks with three independent users (A, B, C) against a local server; refuses to run against non-localhost.

### Database migrations (all additive, no data changes)
- 0002: `simulations.last_frame_url`, `simulations.parent_id`.
- 0003: `blocks`, `reports`, `notifications`, `login_attempts`, `users.session_version`, `messages.client_id` (+ unique per sender), new indexes.

### Not done in this pass (continuation plan)
1. Password reset + email verification + notification emails — needs an email provider key (Resend/Postmark) and a sending domain.
2. Error monitoring — needs a Sentry DSN.
3. Typing indicators, presence, group chats, attachments — next messaging iteration (presence/typing are best on a push provider).
4. Admin moderation screen for `reports` (today: review in the database).
5. Feed pagination, post edit/replies/save, listing edit/favourites, work invitations with accept/decline.
6. Playwright browser suite in CI; login-lockout automated test.
7. Nonce-based CSP to remove `'unsafe-inline'`.
