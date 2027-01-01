# Black Demon Fitness — Gym Management Platform

A full-stack, commercial-grade gym management platform with a dark obsidian & crimson neumorphic design system, public marketing website, unified authentication (Password, Google OAuth 2.0 with PKCE, and WebAuthn Passkeys), complete WhatsApp Business Cloud API integration, PhonePe payments, and a modular biometric attendance device architecture.

> **Security Notice:** Rotate any legacy Meta `WHATSAPP_ACCESS_TOKEN` that may have been exposed in an older `.env` file before enabling Cloud API in production. No legacy tokens are stored in this repository.

---

## Architecture

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts, `@simplewebauthn/browser`.
- **Backend**: Node.js + Express backend modularized under `/server/*.mjs` and mounted into `/server.ts` on port `3000`.
- **Database**: Native Node.js SQLite (`node:sqlite` `DatabaseSync`) for zero-config local/single-node installs, plus PostgreSQL (`pg`) support via `DATABASE_URL`.
- **Security**: `scrypt` salted password hashing, HttpOnly cookies (`SameSite=None; Secure; Partitioned` on HTTPS/proxy) + in-memory Bearer session token, CSRF header verification, rate limiting, optimistic concurrency (`expectedRevision`), HMAC-SHA256 WhatsApp webhooks, constant-time PhonePe webhook verification, and SHA-256 hashed biometric device API keys.

---

## Quick Start (Local Development)

```bash
npm install
cp .env.example .env
npm run dev
```

Visit `http://localhost:3000`. On first launch, click **Login** (or navigate to `/login`) to initialize your administrator account and optionally import an existing JSON backup.

### Scripts

- `npm run dev` — Start Express + Vite dev server on port `3000`
- `npm run build` — Build production frontend bundle (`dist/`)
- `npm start` — Run production Express server serving `dist/`
- `npm test` — Run automated backend & integration test suite (`node --test server/*.test.mjs`)
- `npm run lint` — TypeScript typecheck (`tsc --noEmit`)

---

## Environment Variables

Copy `.env.example` to `.env` and supply only the integrations you enable (never commit `.env`):

| Variable | Purpose |
| --- | --- |
| `PORT` | Server port (defaults to `3000`) |
| `DATABASE_URL` | Optional PostgreSQL connection URL (omit for SQLite) |
| `GYM_TIME_ZONE` | IANA time zone (default `Asia/Kolkata`) |
| `APP_ORIGIN` | Public origin for OAuth, QR codes, and WebAuthn RP checks |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI` | Optional Google Sign-In OAuth 2.0 (PKCE) |
| `WEBAUTHN_RP_ID` / `WEBAUTHN_RP_NAME` | Relying party config for Passkeys |
| `WHATSAPP_CLOUD_API_ENABLED` | Set to `true` only when real Meta credentials are ready |
| `WHATSAPP_ACCESS_TOKEN` | Meta System User permanent token (server-only) |
| `WHATSAPP_PHONE_NUMBER_ID` | Meta WhatsApp Business Phone Number ID |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | WABA ID (for syncing templates) |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Secret string for Meta GET webhook verification |
| `WHATSAPP_APP_SECRET` | Meta App Secret for `X-Hub-Signature-256` verification |
| `PHONEPE_CLIENT_ID` / `PHONEPE_CLIENT_SECRET` / `PHONEPE_CLIENT_VERSION` | Optional PhonePe Standard Checkout credentials |
| `PHONEPE_WEBHOOK_USERNAME` / `PHONEPE_WEBHOOK_PASSWORD` | Basic Auth credentials for PhonePe server callbacks |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | Optional SMTP server for staff invites, guardian OTPs, 48h pre-erasure warnings & 72h breach notices |

---

## Integrations

### 1. Google Sign-In (OAuth 2.0 + PKCE)
Configure an OAuth Web Client in Google Cloud Console with authorized redirect URI:
`https://<your-domain>/auth/google/callback`

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Accounts sign in only if invited or already linked.

### 2. WebAuthn Passkeys (Device Biometrics)
After signing in, open **Settings → Security & Passkeys** to enroll Face ID, Touch ID, Windows Hello, or security keys. Only public keys and counters are stored on the server — raw biometrics never leave the user's device.

### 3. WhatsApp Business Cloud API
- Without credentials, outbound actions save honestly as **drafts** (with manual `wa.me` links) and never fake delivery.
- **Webhook endpoint**: `https://<your-domain>/api/whatsapp/webhook` (GET verification + POST HMAC-SHA256 verified events).
- All 10 automation rules start **disabled** by default and bulk campaigns automatically skip opted-out members.

### 4. PhonePe Payments
Checkout orders are created server-side via `/api/payments/phonepe/orders`. Callbacks verify Basic Auth with `timingSafeEqual`, confirm order amounts, and deduplicate repeat webhook deliveries.

### 5. Physical Biometric Attendance Terminals
Register terminals inside **Biometric Devices** to obtain a **one-time API key** (stored as SHA-256 hash). Devices post attendance events to `POST /api/devices/ingest` with `X-Device-API-Key`.

Vendor-specific protocol adapters (`zkteco-push`, `hikvision-isapi`, `essl-iclock`, `suprema-biostar`) are reserved as `awaiting_hardware_spec` pending terminal credentials and LAN/gateway specs.

---

## Feature Status Matrix

| Feature | Status |
| --- | --- |
| Public marketing website (`/`, `/features`, `/about`, `/contact`, `/privacy`, `/terms`) | Implemented & tested |
| First-time setup, password auth (`scrypt`), CSRF, RBAC (6 roles), 48h invites | Implemented & tested |
| WebAuthn / Passkey login, enrollment, revocation | Implemented (requires HTTPS/localhost browser test) |
| Google Sign-In (OAuth 2.0 + PKCE) | Implemented (awaiting server OAuth credentials) |
| Members, Archive, Photo/Camera capture, Renewal, Freeze, PNG Membership Card | Implemented |
| Attendance Log, Desk Check-In, Duplicate Guard, Printable SVG QR Standee | Implemented |
| Payments, Invoices, Printable Receipts, Reports (Recharts), CSV, JSON & AES-256-GCM Encrypted Backups | Implemented & tested |
| PhonePe Standard Checkout & verified webhooks | Implemented (awaiting merchant credentials) |
| WhatsApp Center (Inbox, 10 Automations, Templates, Opt-In Campaigns, Webhooks) | Implemented & tested (draft mode active until Meta credentials enabled) |
| DPDP Act/Rules readiness (10-language notice, guardian OTP/ID verification, nominee, Consent Manager registry, 48h pre-erasure, 72h breach log, 365-day audit lock, DPA & legal review tracker) | Implemented & tested |
| Biometric Device Registry + Generic Webhook Ingest + ZKTeco ADMS push | Implemented & tested |
| Other vendor biometric adapters (Hikvision, eSSL, Suprema) | Reserved (`awaiting_hardware_spec`) |
