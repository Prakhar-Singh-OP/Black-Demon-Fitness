# Security Summary

All critical bugs and the 4 launch-blocking risks have been fixed and verified (build, typecheck, `34/34` tests, and `npm audit --omit=dev` reporting **0 vulnerabilities**).

## Fixed & Verified

| Severity | Finding | Where | What Was Fixed |
| --- | --- | --- | --- |
| High | Server crash when verifying parent/guardian OTP (`sha256` undefined) | `server/app.mjs` | Switched all 4 calls to `tokenHash(...)`. |
| High | Unauthenticated ZKTeco ADMS routes (`/iclock/cdata`, `/iclock/getrequest`) | `server/app.mjs`, `render.yaml`, `.env.example` | Added `ZKTECO_SHARED_SECRET` (constant-time header/query check) and `ZKTECO_ALLOWED_IPS` allowlist; production fails closed (`503`) unless at least one (or explicit `ZKTECO_ALLOW_SERIAL_ONLY=true`) is set. |
| High | Broad non-admin `PUT /api/state` overwrites | `server/app.mjs` | Blocked non-admin staff from permanently deleting members, re-enabling WhatsApp after a member opted out, modifying or deleting historical paid receipts, deleting protected compliance/lead/review/freeze entries, or bulk-wiping other record lists. |
| High | Open first-time `/api/setup` claim window | `server/app.mjs`, `src/types.ts`, `src/App.tsx`, `src/components/auth/AuthPage.tsx`, `render.yaml` | Protected `/api/setup` with constant-time `SETUP_TOKEN` (auto-generated on Render via `generateValue: true`); production fails closed (`503`) if unset; added a Setup Token field on the setup screen when required. |
| Medium | Global email lockout on `POST /api/login` | `server/app.mjs` | Replaced global email lockout with IP+email (`8/15m`) and per-IP (`30/15m`) limits so wrong guesses from another network cannot lock out an owner's email. |
| Medium | Global rate-limit reset bypass (`map.clear()`) | `server/app.mjs` | Evicts only oldest overflow entries instead of wiping active counters. |
| Medium | Concurrent save race conditions | `server/app.mjs` | Added revision-match checks on ZKTeco and biometric ingest and retry logic on WhatsApp STOP opt-outs. |
| Medium | WhatsApp opt-out bypass when `memberId` omitted | `server/app.mjs` | Matches normalized phone against members before sending. |
| Medium | Expired/frozen member self-check-in & unlimited renewal spam | `server/app.mjs` | Blocked frozen/expired check-ins (`403`) and rate-limited renewal requests (`10/15m`). |
| Medium | Missing `package-lock.json` & Render `esbuild` peer conflict | `package.json`, `package-lock.json`, `render.yaml` | Aligned `esbuild` to `^0.28.0` for Vite 8 compatibility, generated `package-lock.json`, switched Render build to `npm ci --include=dev && npm run build`, and switched `PHONEPE_ENV` default to `production`. |
| Low | Case-sensitive `"due"` status, backup decrypt edge cases, `NaN` retention settings | `server/app.mjs` | Normalized `"due"` checks, validated GCM byte lengths and JSON parsing (`400`), and used `boundedInt(...)` for retention settings. |

## Remaining Operator Steps on Render

- After deploying via `render.yaml`, copy the auto-generated `SETUP_TOKEN` from Render **Environment** to complete your first-time owner setup.
- Fill in your real domain values for `APP_URL`, `APP_ORIGIN`, `WEBAUTHN_RP_ID`, and `WEBAUTHN_ORIGIN` in Render Environment before inviting staff or enabling passkeys.
- Configure `ZKTECO_SHARED_SECRET` and/or `ZKTECO_ALLOWED_IPS` (or explicitly set `ZKTECO_ALLOW_SERIAL_ONLY=true` only if behind a private network/VPN) before connecting biometric terminals.
- Supply live PhonePe credentials when using `PHONEPE_ENV=production` (or temporarily set `PHONEPE_ENV=sandbox` while testing).

## Optional Future Hardening

- Unauthenticated public forms (`/api/public/join`, `/api/public/contact`, `/api/public/review`) still store entries in capped arrays inside `app_state`; moving them to dedicated database tables will prevent spam from ever evicting older records.
- In-memory rate limits, SSE clients, and PhonePe token cache reset on restart and do not share across multiple server instances.
- WebAuthn currently sets `requireUserVerification: false` (presence check without requiring biometric/PIN).
