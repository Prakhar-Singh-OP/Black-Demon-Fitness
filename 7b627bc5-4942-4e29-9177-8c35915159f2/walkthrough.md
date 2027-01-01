# Security Summary

**Reviewed Files**: 30
**Issues Resolved**: 19 (1 Critical, 4 High, 7 Medium, 7 Low — plus dependency and route checks verified clean)

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Broken Rate Limiting & Runtime 500s | `server/app.mjs` | 2537, 2657, 2791 | `checkRateLimit()` was called without its rate-limit `Map` argument on progress logs, guest pass creation, and guest pass redemption, throwing a runtime error on every call and disabling throttling. | Critical | Fixed | Added a dedicated `actionAttempts` map and passed it properly on all three routes; verified via end-to-end tests (`201`/`200`). |
| Local Database Exposure Risk | `.gitignore` | 9 | Live SQLite files (`data/black-demon-fitness.sqlite`, `-shm`, `-wal`) were not ignored by Git and could accidentally be committed to GitHub. | High | Fixed | Added `data/`, `*.sqlite`, `*.sqlite-shm`, `*.sqlite-wal`, `*.db`, `*.db-journal`, `*.pem`, and `*.key` to `.gitignore`. |
| Unsigned Webhook Acceptance | `server/app.mjs` | 1775 | `POST /api/whatsapp/webhook` skipped signature verification whenever `WHATSAPP_APP_SECRET` was missing, allowing forged inbound messages and status updates. | High | Fixed | Changed webhook verification to fail closed (`503` if secret missing when Cloud API is enabled or in production; `401` on invalid/missing signature). |
| Cross-Gym Device Hijack & Weak Access Controls | `server/app.mjs` | 3051, 3117, 3185, 3337, 3570, 3637 | Members could read gym-wide WhatsApp templates and automations; `accountant` could invoke class booking/renewal routes for others; `zkteco-push` allowed blank or duplicate active serial numbers across gyms. | High | Fixed | Restricted WhatsApp template/automation reads to `admin`/`manager`/`frontdesk`; scoped booking/renewal/progress endpoints to authorized roles; enforced unique valid serial numbers on `zkteco-push` devices (`409` on duplicate). |
| Passkey Flow Mismatch & Session Hardening | `server/app.mjs`, `src/components/auth/AuthPage.tsx`, `src/components/dashboard/SettingsView.tsx` | 272, 887, 2091, 2406 | Passkey registration/login sent mismatched JSON keys so MFA could not complete; sessions lasted 90 days; role/permission edits did not revoke old sessions; unknown emails skipped password hashing (timing difference); no global per-email lockout or revoke-all/password-change endpoints existed. | High | Fixed | Fixed WebAuthn client/server contracts; tightened session lifetime to 14 days (30-day absolute cap); added dummy `scrypt` check, per-email lockout, `POST /api/account/password`, and `POST /api/sessions/revoke-all`; revoked active sessions on any role or tab-permission update. |
| Host Header Injection & Origin Trust | `server/app.mjs` | 331–360 | `requestOrigin()` trusted raw `Host` / `X-Forwarded-Host` headers when `APP_ORIGIN` was unset, and `isSameOrigin()` accepted the raw header even when `APP_ORIGIN` was configured. | Medium | Fixed | Validated fallback hostnames against a strict allowlist regex and prioritized configured `APP_ORIGIN` / `RENDER_EXTERNAL_URL` / `APP_URL`. |
| Missing Browser Security Headers (CSP & Frame Guard) | `server/app.mjs` | 782–815 | Responses lacked `Content-Security-Policy` and `X-Frame-Options` headers. | Medium | Fixed | Added a strict production CSP (`script-src 'self'`, `object-src 'none'`, `frame-ancestors 'self'`) and `X-Frame-Options: SAMEORIGIN` in production, while keeping safe preview-iframe compatibility outside production. |
| Unsafe External Link Handling | `src/components/dashboard/EngageView.tsx`, `src/lib/format.ts`, `src/components/whatsapp/WhatsAppCenterView.tsx`, `server/app.mjs` | 120, 534, 1268 | Dynamic URLs (`googleReviewUrl`, `instagram`, `facebook`, `youtube`) were not restricted to `http://` or `https://`; one WhatsApp link omitted `noopener`. | Medium | Fixed | Added `safeHttpUrl()` validation on both server writes/public reads and UI links, and updated `rel="noopener noreferrer"`. |
| WhatsApp Opt-Out Compliance Gap | `server/app.mjs` | 1809 | Inbound `STOP` / `UNSUBSCRIBE` webhook replies were stored as messages without turning off `member.whatsappOptIn`, contradicting the Privacy Policy. | Medium | Fixed | Added automatic opt-out enforcement that sets `whatsappOptIn = false`, records `whatsappOptOutAt`, broadcasts state, and logs an audit event. |
| Unvalidated Image Data URLs & Uploads | `server/app.mjs`, `src/components/dashboard/MembersView.tsx`, `src/components/dashboard/SettingsView.tsx` | 585, 3550, 1029, 340 | `validateState()` did not sanitize `settings.logo`, `settings.customUpiQr`, `transformations`, or `coaches` photos; membership card upload lacked PNG magic-byte/size checks; two file inputs accepted `image/*` (including SVG). | Medium | Fixed | Enforced raster-only base64 data URL sanitization inside `validateState()`, added 5 MB + PNG magic-byte verification on membership cards, and narrowed file pickers to PNG/JPEG/WebP. |
| ZKTeco ADMS Validation & Phone Match Bug | `server/biometric-adapter.mjs`, `server/app.mjs` | 96, 1850, 1931 | `/iclock/*` lacked rate limits, serial format checks, and timestamp bounds; non-numeric PINs could match members with empty phone strings (`"" === ""`). | Medium | Fixed | Enforced serial regex (`^[A-Za-z0-9._-]{4,64}$`), per-IP+SN rate limits, timestamp window (30 days back / 1 day future), and minimum 7-digit phone matching. |
| PostgreSQL TLS Verification | `server/database.mjs` | 570 | Managed PostgreSQL connections only enabled TLS when `DATABASE_SSL_CA` was supplied. | Medium | Fixed | Automatically enabled verified TLS (`rejectUnauthorized: true`) when `DATABASE_SSL=true`, `DATABASE_SSL_CA`, or `sslmode=require|verify-ca|verify-full` is present. |
| Global 25 MB Body Limit | `server/app.mjs` | 815 | All endpoints (including `/api/login` and public forms) accepted 25 MB JSON payloads. | Low | Fixed | Lowered default JSON body limit to `256kb` and scoped larger limits solely to `/api/state`, `/api/setup`, and `/api/whatsapp/membership-card`. |
| Error Message Exposure | `server/app.mjs`, `server/whatsapp-provider.mjs` | 3828, 17 | Global error handler matched substrings `"Meta"`/`"PhonePe"` in error messages instead of explicit flags. | Low | Fixed | Tagged intentionally user-facing upstream errors with `expose: true` and returned generic messages for all other 500 errors. |
| Standalone Cookie Tightening & Timeouts | `server.ts`, `render.yaml`, `.env.example`, `server/app.mjs` | 39, 14, 437 | HTTP server lacked request/header timeouts; Render standalone production cookies defaulted to `SameSite=None`. | Low | Fixed | Added `requestTimeout`, `headersTimeout`, and `keepAliveTimeout` in `server.ts` and enabled `COOKIE_SAMESITE=lax` in `render.yaml` (keeping iframe compatibility in preview). |
| Self-Service Member Export & Primary-Gym Admin Scoping | `server/app.mjs` | 3808, 3832 | No member-scoped personal data export endpoint existed; `/api/contact-enquiries` did not check primary gym ownership. | Low | Fixed | Added `GET /api/member/export` strictly scoped to the signed-in member's own record and restricted `/api/contact-enquiries` to the primary gym admin. |
| Staff Check-In QR Routing | `src/App.tsx` | 158, 187 | Scanning `/app?staffCheckin=1` did not navigate staff directly to the **Attendance & Salary** (`hr`) screen. | Low | Fixed | Parsed `staffCheckin=1` during bootstrap and routed authorized users directly to `hr`. |
| Local UPI QR Validation & Download Extension | `src/components/shared/UpiQrDualPanel.tsx` | 9–24, 188 | `localStorage` fallback QR image lacked a raster data-URL format check, and downloads hardcoded `.webp` even for JPEG/PNG images. | Low | Fixed | Enforced raster image base64 data-URL validation on read/write and prop usage, and matched downloaded file extension to the image MIME type. |
| Public Join Logo Check | `src/components/public/JoinOnlinePage.tsx` | 151 | Public join page logo did not double-check image scheme on the client side before rendering. | Low | Fixed | Added client-side raster data-URL / relative-path check with safe fallback to the default gym logo. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Dependencies | `bun.lock` | `bun audit` checked **372 packages** and reported **0 known vulnerabilities**. |
| Secrets Management | `src/`, `.env.example` | Zero private API keys or credentials found in frontend source code; all provider tokens load exclusively from server environment variables. |
| Password Storage | `server/app.mjs` | Uses salted `scrypt` (`N=16384, r=8, p=1`, unique 16-byte random salt) with `timingSafeEqual` verification and a 12-character minimum policy. |
| SQL Injection Protection | `server/app.mjs`, `server/database.mjs` | All database queries use parameterized placeholders (`?` on SQLite, `$1..$N` on PostgreSQL) with no user-input string interpolation. |
| XSS Protection | `src/` | Zero `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `eval()`, or `new Function()` calls in frontend code. |
| Token & Cookie Storage | `src/lib/api.ts` | Auth tokens are kept strictly in JavaScript memory (never `localStorage`), and session cookies use `HttpOnly`, `Secure`, and `SameSite` flags. |
| Service Worker Cache | `public/sw.js` | Explicitly skips caching `/api/*` and `/auth/*` routes so authenticated data is never stored offline. |
| External Configuration | `render.yaml`, `.env.example` | **Needs Follow-Up**: Set production secrets (`APP_ORIGIN`, `DATABASE_URL`, `WHATSAPP_*`, `GOOGLE_*`, `SMTP_*`) in Render and configure Meta Webhook, Google OAuth Redirect URI, and ZKTeco ADMS domain on the published HTTPS URL. |

---

## PoC Verification

### 1. Broken Rate Limiting / Runtime Error on Action Routes
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Map Argument in Rate Limiter |
| Impact | Critical |
| Affected File | `server/app.mjs:2537, 2657, 2791` |
| Test Scenario | Authenticated `POST /api/progress-logs`, `POST /api/guest-passes`, and `POST /api/guest-passes/redeem` |

#### How It Was Fixed
Created a dedicated `actionAttempts` `Map` and passed it as the first parameter to `checkRateLimit()` across all three handlers.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request arrives at `/api/progress-logs`, `/api/guest-passes`, or `/api/guest-passes/redeem` | Handler authenticates session & CSRF |
| 2 | Calls `checkRateLimit(actionAttempts, key, limit, windowMs)` | Properly tracks request counts per user in `Map` |
| 3 | Within limit: proceeds to DB update; over limit: returns `429` | **Handled Safely** |

#### Conclusion
**Fix Verified** — Automated tests confirmed `201` on progress logs, `201` on guest pass creation, and `200` on guest pass redemption.

---

### 2. WhatsApp Webhook Fail-Closed Signature & Automatic STOP Opt-Out
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsigned Webhook Acceptance & Opt-Out Compliance Gap |
| Impact | High / Medium |
| Affected File | `server/app.mjs:1775–1835` |
| Test Scenario | (a) `POST /api/whatsapp/webhook` with `WHATSAPP_CLOUD_API_ENABLED=true` and empty `WHATSAPP_APP_SECRET`; (b) invalid `X-Hub-Signature-256`; (c) valid signed inbound `"STOP"` text from an opted-in member |

#### How It Was Fixed
Enforced signature requirement whenever `appSecret` is configured, Cloud API is enabled, or `NODE_ENV === "production"`, and added automatic opt-out mutation when a matched member texts `STOP` / `UNSUBSCRIBE` / `OPT OUT` / `CANCEL`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unsigned request arrives with Cloud API enabled and no secret | Rejected with `503 Service Unavailable` |
| 2 | Request arrives with bad `X-Hub-Signature-256` | Rejected with `401 Unauthorized` |
| 3 | Valid signed `"STOP"` arrives for opted-in member | `member.whatsappOptIn` flipped to `false` and audited |

#### Conclusion
**Fix Verified** — Automated tests confirmed `503` (missing secret), `401` (invalid signature), and `whatsappOptIn === false` after `"STOP"`.

---

### 3. ZKTeco Serial Validation & Cross-Gym Uniqueness
#### Summary
| Field | Value |
|---|---|
| Issue Type | Invalid Serial Reflection & Duplicate Active Serial Registration |
| Impact | High / Medium |
| Affected File | `server/biometric-adapter.mjs:96`, `server/app.mjs:1850, 3337` |
| Test Scenario | `GET /iclock/cdata?SN=../evil`, registering invalid serial `a;b`, and registering an already-active ZKTeco serial `ZK-TEST-9001` |

#### How It Was Fixed
Added `isValidDeviceSerial()` (`^[A-Za-z0-9._-]{4,64}$`), enforced uniqueness across active devices on registration, added per-IP+SN rate limits, enforced replay timestamp bounds, and required 7+ digit phone matching.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `GET /iclock/cdata?SN=../evil` hits handler | Rejected with `400 Bad Request` before DB query |
| 2 | `POST /api/devices` with `serialNumber: "a;b"` | Rejected with `400 Bad Request` |
| 3 | Duplicate `POST /api/devices` with `"ZK-TEST-9001"` | Rejected with `409 Conflict` |

#### Conclusion
**Fix Verified** — Automated tests confirmed `400`, `400`, and `409` respectively while legitimate ZKTeco handshakes and check-ins continue to pass.

---

### 4. Unsafe URL & SVG Data Image Sanitization
#### Summary
| Field | Value |
|---|---|
| Issue Type | Malicious URL Scheme & SVG Upload Storage |
| Impact | Medium |
| Affected File | `server/app.mjs:585, 1268`, `src/components/dashboard/EngageView.tsx:120` |
| Test Scenario | `PUT /api/state` containing `googleReviewUrl: "javascript:alert(1)"`, `instagram: "data:text/html,..."`, and SVG base64 payloads in `logo` and `customUpiQr` |

#### How It Was Fixed
Validated all external links through `safeHttpUrl()` (`http:`/`https:` only) and all stored image data URLs through `sanitizeDataImage()` (JPEG/PNG/WebP base64 only, size-bounded).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `PUT /api/state` passes payload into `validateState()` | Strips non-http(s) URLs and non-raster data URLs to `""` |
| 2 | Public routes and `EngageView` read settings | Only safe URLs and raster images are returned or rendered |

#### Conclusion
**Fix Verified** — Automated tests confirmed all four malicious fields were sanitized to empty strings.

---

### 5. Immediate Session Revocation & Scoped Body Limits
#### Summary
| Field | Value |
|---|---|
| Issue Type | Stale Privileged Sessions & Oversized Request Bodies |
| Impact | High / Low |
| Affected File | `server/app.mjs:815, 2091, 2406` |
| Test Scenario | 300 KB JSON sent to `POST /api/login`; password change on session 1 while session 2 is active; `POST /api/sessions/revoke-all`; admin `PATCH /api/users/:id` changing staff tabs |

#### How It Was Fixed
Scoped JSON body parser limits (`256kb` default, `25mb` only on `/api/state` and `/api/setup`), revoked all user sessions on role/tab changes, and added `POST /api/account/password` and `POST /api/sessions/revoke-all`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | 300 KB payload hits `/api/login` | Rejected with `413 Payload Too Large` |
| 2 | Password changed on session 1 | Session 2 immediately gets `401 Unauthorized` |
| 3 | `POST /api/sessions/revoke-all` called | Session 1 immediately gets `401 Unauthorized` |
| 4 | Admin updates staff role or custom tab access | Previous staff session immediately gets `401 Unauthorized` |

#### Conclusion
**Fix Verified** — All session revocation and payload-limit assertions passed in `npm test` (27/27 tests green).
