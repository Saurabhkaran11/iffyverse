# Implementation changelog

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
