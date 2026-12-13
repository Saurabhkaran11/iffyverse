# Security audit — iffyverse

Scope: all server actions (`src/app/actions/*`), route handlers (`src/app/api/*`), auth (`src/lib/auth.ts`),
storage, headers. Status column reflects the code after this pass.

| # | Area | Finding | Severity | Status |
|---|---|---|---|---|
| 1 | Authorization (IDOR) | Every mutation derives the user from the session cookie, never from client input, and scopes writes with `AND owner = me` (posts, comments, listings, universes, simulations) or `getProjectAccess` (work). Simulation continuation checks owner + universe + status server-side. | — | ✅ Verified by tests |
| 2 | Private data | Messages queried only where the viewer is sender or recipient; projects only for members. | — | ✅ Verified (user C test) |
| 3 | Login brute force | No attempt limiting. | High | ✅ Fixed: 10 failed attempts / 15 min per account and per IP → temporary lockout (`login_attempts`). |
| 4 | Session revocation | 30-day JWT; logout only cleared this device; deleting a cookie server-side impossible. | Medium | ✅ Fixed: `users.session_version` in the token; "Log out everywhere" bumps it. |
| 5 | Account enumeration | Login said "This account uses Google sign-in". | Low | ✅ Fixed: generic message. Sign-up still says an email is taken (standard UX trade-off). |
| 6 | Abuse / spam | No rate limits on posts, comments, messages. | Medium | ✅ Fixed: per-user limits on messages (30/min), posts (20/h), comments (60/h). |
| 7 | Harassment | No block or report. | High (launch) | ✅ Fixed: block (hides messages both ways, prevents new messages/follows) and report (posts, messages, listings, users) stored for review. |
| 8 | Input validation | Some actions accepted any string as an id → database errors (500). | Low | ✅ Fixed: UUID validation helper on id inputs. |
| 9 | XSS | React escapes output; markdown renderer for AI text doesn't allow raw HTML; CSP `script-src 'self' 'unsafe-inline'`, `object-src 'none'`, `frame-ancestors 'none'`. | — | ✅ (Future: nonce-based CSP to drop `unsafe-inline`.) |
| 10 | CSRF | Server actions check Origin (Next.js built-in); cookie SameSite=Lax; JSON routes require the session cookie and same-origin POST. | — | ✅ |
| 11 | SQL injection | Drizzle parameterises all queries; `sql` templates use bound values. | — | ✅ |
| 12 | Uploads | Type allow-list (png/jpeg/webp), size caps, random UUID names, server-generated paths; local file route validates name with a strict regex (no traversal). | — | ✅ |
| 13 | Secrets | API keys only in server env (`server-only` modules); nothing prefixed `NEXT_PUBLIC_`. `.env*` gitignored. | — | ✅ |
| 14 | Headers | CSP, HSTS (prod), nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy. | — | ✅ |
| 15 | Password reset / email verification | Missing. | Medium | ❌ Blocked: needs an email provider. |
| 16 | Audit log | No log of sensitive operations. | Low | 🟡 Account deletion, log-out-everywhere and reports are recorded server-side in logs; a table-backed audit log is on the roadmap. |
| 17 | Row Level Security | Not applicable (no Supabase; single DB role). Authorization is enforced in the app layer and covered by tests. | — | Documented |

## Multi-user verification
`scripts/multiuser.mjs` creates three independent accounts (A, B, C) against a running server and checks that C cannot
read A↔B messages, cannot continue A's simulations, cannot edit A's records, blocked users cannot message, rate limits
trigger, and duplicate sends are ignored.
