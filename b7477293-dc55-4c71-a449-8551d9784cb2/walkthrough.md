# Security Summary

**Reviewed Files**: 24 (backend modules, database layer, provider integrations, server entry point, frontend client libraries, deployment config, and package manifests)
**Issues Resolved**: 9

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Missing CSRF Check | `server/app.mjs` | 551 | `requireSession(req, res)` ignored its `{ csrf: true }` option, leaving 16 cookie-authenticated `POST` routes (email test, encrypted backup export/decrypt, privacy requests, guardian verify, nominee, consent manager, retention, breach, audit purge) without CSRF token checks. | High | Fixed | Updated `requireSession(req, res, options = {})` to enforce `requireCsrf(req, res, session)` whenever `options.csrf` is true. |
| Guardian OTP Race & Binding | `server/app.mjs` | 1640, 4686 | Verified guardian OTP tokens could be re-issued before expiry, weren't bound to the submitted guardian email, and weren't atomically marked consumed. | High | Fixed | Bound token consumption to matching `guardian_email`, guarded `UPDATE` with `AND consumed_at IS NULL` (checking `changes === 1`), blocked re-verifying already-verified OTPs, and cleaned up expired rows. |
| Unthrottled Decrypt / Export | `server/app.mjs` | 4283, 4324 | `POST /api/backup/decrypt` and `/api/backup/export-encrypted` ran expensive password key derivation with no rate limit, allowing passphrase guessing and CPU exhaustion. | Medium | Fixed | Added per-user rate limits (10 requests / 15 min) on both routes. |
| Unbounded Live Connections | `server/app.mjs` | 2637 | `GET /api/events` (SSE) had no limit on open live connections per user or gym. | Medium | Fixed | Added connection caps (10 per user, 100 per gym) returning `429` when exceeded. |
| Missing Failed-Login Audit | `server/app.mjs` | 1025 | Failed password and mobile-mismatch login attempts were not logged to `audit_events`. | Medium | Fixed | Recorded failed sign-in attempts in `audit_events` without logging passwords or exposing account existence to callers. |
| Per-Email OTP Spam | `server/app.mjs` | 4648 | Guardian OTP sending was rate-limited only by IP address, not per recipient email. | Medium | Fixed | Added per-email rate limiting (3 codes / 15 min) and automatic cleanup of expired OTP rows. |
| Unchecked Order Member & Rate Limit | `server/app.mjs` | 3701 | PhonePe order creation did not verify the target member existed in the gym roster or limit repeated calls. | Low | Fixed | Added member existence verification and per-user rate limiting (15 / 10 min) on order creation, plus invite creation rate limiting (25 / 10 min). |
| Weak Client Record ID RNG | `src/lib/format.ts` | 3 | Client helper `uid()` used `Math.random()` instead of Web Crypto. | Low | Fixed | Switched `uid()` to `crypto.randomUUID()` with a `crypto.getRandomValues()` fallback. |
| Unsafe Default Integration Flag | `render.yaml` | 26 | `WHATSAPP_CLOUD_API_ENABLED` defaulted to `"true"` in deployment config. | Low | Fixed | Changed default to `"false"` so outbound messaging only activates after explicit opt-in with rotated credentials. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Dependencies | `package.json`, `bun.lock` | `bun audit` checked 356 packages with **0 known vulnerabilities**. |
| Secrets & Environment | `.gitignore`, `.env.example` | No literal credentials found in source; `.env*`, `data/`, `*.sqlite*`, `*.db`, `*.pem`, `*.key` excluded from Git. |
| Password Hashing & Enumeration | `server/app.mjs` | Uses `scrypt` (`N=16384, r=8, p=1`) with unique 16-byte random salts, constant-time comparison, and dummy hash verification on unknown emails. |
| Database Queries & Isolation | `server/database.mjs`, `server/app.mjs` | All SQL queries use parameterized placeholders across SQLite and PostgreSQL; every query scopes by server-derived `gym_id`. |
| Webhooks & Integrations | `server/whatsapp-provider.mjs`, `server/phonepe-provider.mjs` | Fail-closed HMAC-SHA256 verification for WhatsApp webhooks; constant-time Basic Auth plus server-to-server order status check for PhonePe webhooks. |
| File Uploads & CSV Output | `server/app.mjs`, `src/lib/format.ts` | PNG magic-byte verification on card uploads, SVG/data-URL sanitization, `safeHttpUrl()` protocol allowlisting, and CSV formula-injection neutralization. |
| Headers & Transport | `server/app.mjs`, `server.ts` | `X-Powered-By` disabled, `nosniff`, `no-referrer`, `Permissions-Policy`, `COOP`, HSTS on HTTPS, `no-store` on API routes, strict production CSP (`frame-ancestors 'self'`), and server request/header timeouts. |
| Encrypted Backups | `server/app.mjs` | Passphrase-derived AES-256-GCM encryption with authenticated tag verification and never storing the passphrase. |
| External Configuration | Production Hosting | Custom HTTPS domain, PostgreSQL (`DATABASE_URL` with SSL), rotated Meta/PhonePe/Google OAuth/SMTP secrets, and real Grievance Officer contact details still require setup outside the codebase. |

## PoC Verification

### Missing CSRF Protection on Sensitive Cookie Routes
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing CSRF Verification on Cookie-Authenticated Mutations |
| Impact | High |
| Affected File | `server/app.mjs:551` |
| Test Scenario | Send `POST /api/email/test`, `/api/backup/export-encrypted`, `/api/backup/decrypt`, `/api/privacy/breaches`, and `/api/audit/purge-expired` with a valid `bdf_session` cookie and **no** `X-CSRF-Token` header. |

#### How It Was Fixed
Updated `requireSession(req, res, options = {})` to invoke `requireCsrf(req, res, session)` whenever `options.csrf` is `true`, enforcing both Origin verification and constant-time CSRF token matching for cookie sessions across all 16 routes while leaving in-memory Bearer sessions unaffected.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Cross-site `POST` arrives with `Cookie: bdf_session=...` and no `X-CSRF-Token` | Enters route handler |
| 2 | Handler calls `requireSession(req, res, { csrf: true })` at `server/app.mjs:551` | Calls `requireCsrf(req, res, session)` |
| 3 | `requireCsrf` compares header token to session `csrf_token` with `timingSafeEqual` | Mismatch returns HTTP `403` and aborts mutation |

#### Conclusion
**Fix Verified** - Automated tests confirm all tested sensitive routes reject cookie `POST` requests missing `X-CSRF-Token` with `403`, and succeed when the valid token is supplied.

### Guardian OTP Replay & Email-Mismatch Bypass
#### Summary
| Field | Value |
|---|---|
| Issue Type | Verification Token Replay / Race Condition |
| Impact | High |
| Affected File | `server/app.mjs:1640`, `server/app.mjs:4686` |
| Test Scenario | Attempt to verify an already-verified OTP code twice, or consume one guardian's verified token with a different `guardianEmail`. |

#### How It Was Fixed
Restricted `verify-otp` to rows where `verified_at IS NULL AND consumed_at IS NULL` atomically, checked `changes === 1`, added per-email OTP rate limiting, and required `verif.guardian_email === guardianEmail` plus an atomic `AND consumed_at IS NULL` update during `/api/public/join`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Replay request arrives at `/api/public/guardian/verify-otp` | Checks `row.verified_at` and rejects with HTTP `400` |
| 2 | Token submission arrives at `/api/public/join` with mismatched email or reused token | `verif.guardian_email === guardianEmail` fails or `UPDATE ... WHERE consumed_at IS NULL` updates `0` rows |
| 3 | Minor signup proceeds | Never stamped as `otp` verified unless the single-use email-matched update succeeds |

#### Conclusion
**Fix Verified** - Single-use atomic checks prevent both replay and cross-email reuse of parental verification tokens.

### Unthrottled Backup Decryption Guessing
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Rate Limiting on Key Derivation Route |
| Impact | Medium |
| Affected File | `server/app.mjs:4324` |
| Test Scenario | Send 12 consecutive `POST /api/backup/decrypt` requests from an authenticated admin session. |

#### How It Was Fixed
Added per-user rate limiting (`10` attempts per `15` minutes) before running `scrypt` / AES-256-GCM decryption.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Requests 1–10 reach `POST /api/backup/decrypt` | Processed within limit |
| 2 | Request 11 hits `checkRateLimit(actionAttempts, "backup_dec:...", 10, 15 * 60_000)` | Limit exceeded |
| 3 | Handler exits before key derivation | Returns HTTP `429` |

#### Conclusion
**Fix Verified** - Automated test confirms repeated decryption attempts trigger HTTP `429` before expensive CPU work runs.
