# Black Demon Fitness — Retention, Engagement & Self-Service Suite

This upgrade adds all five requested capabilities across the **Main Page**, **Member Portal**, and **Owner/Staff Dashboard**: a **Live Floor Crowd Meter**, **Workout Streaks & Enhanced At-Risk Alerts**, a **Progress & Personal Records (PR) Log**, **Single-Use Guest Pass & Referral QR**, and **Quick Membership Freeze Requests**. Every feature plugs into the existing Black Demon Fitness workspace and database while keeping your existing `public/assets/aistudio/` files completely untouched.

---

## User Review & Critical Decisions

> [!IMPORTANT] Confirm defaults before execution
> All three Phase 1 choices are locked in below. The remaining operational defaults (capacity, freeze window, guest pass validity) can be adjusted anytime from Gym Settings once built.

- **Confirmed — Feature Scope**: Build all five ideas together in one cohesive release.
- **Confirmed — Surface Visibility**: Surface across the **Main Page**, **Member Portal**, and **Owner/Staff Dashboard**.
- **Confirmed — Public Assets**: Keep existing reference files inside `public/assets/aistudio/` untouched for now.
- **Recommended Defaults (editable later in Settings)**:
  - *Floor Capacity*: **35 active members** per 75-minute workout window (`Quiet` ≤ 40%, `Moderate` 41–75%, `Busy` > 75%).
  - *At-Risk Threshold*: Uses your existing `atRiskDays` setting (**7 days** default), now also catching active members who joined 7+ days ago with zero visits yet.
  - *Guest Pass Validity*: **7 days** from generation, single-use, capped at **2 active passes** per member at a time.
  - *Membership Freeze*: Max **30 days** per request; requires staff/owner approval before pausing status and extending the member's expiry date automatically.

---

## 1. Overview & Core Concept

- **What It Does**: Turns Black Demon Fitness from a front-desk management tool into a daily habit and retention platform for members, trainers, and owners.
  1. **Live Floor Crowd Meter** — Real-time occupancy estimate (`Quiet` / `Moderate` / `Busy`) calculated strictly from recent QR and desk check-in timestamps (75-minute rolling window), plus a peak-hours strip showing typical busy vs. calm slots.
  2. **Workout Streaks & Enhanced At-Risk Alerts** — Displays each member's current visit streak, best streak, and weekly workout consistency in the Member Portal; upgrades the Dashboard's existing At-Risk card with never-visited active members, streak drop indicators, and one-tap WhatsApp check-in nudges.
  3. **Progress & Personal Records (PR) Log** — Tracks body weight, waist/chest/arm measurements, and key lift PRs (Bench, Squat, Deadlift, Overhead Press, custom) with clean trend charts and automatic PR badges whenever a member beats their best lift.
  4. **Single-Use Guest Pass & Referral QR** — Lets active members generate a shareable one-time trial pass QR code for a friend; front-desk staff redeem it in one click (automatically adding an inquiry + linked referral record so both members can be rewarded when the friend joins).
  5. **Quick Membership Freeze** — Gives members a simple request form for travel or medical breaks with date range and reason; owners/managers approve or decline from the Dashboard, automatically marking the plan frozen and shifting the expiry date forward by the approved number of days.
- **Target Audience**: Gym visitors evaluating when to visit (Main Page), active members tracking habits and perks on their installed mobile PWA (Member Portal), and owners/managers/trainers driving retention and front-desk speed (Dashboard).
- **Key Value**: Gives members a compelling reason to open the installed app every week, streamlines guest referrals without paper passes, eliminates manual expiry math on freezes, and helps staff re-engage slipping members before they cancel.

---

## 2. User Experience & Visual Design

- **Key User Flows**:
  - **Visitor on Main Page**: Sees a compact, touch-friendly floating glass **Live Floor Crowd Meter** right beneath the hero actions showing the current status (`Quiet`, `Moderate`, or `Busy`), last-updated label, and an expandable mini hourly bar chart comparing typical peak hours—plus a subtle showcase line highlighting Member Streaks, PR Tracking, and Guest Passes.
  - **Member inside Member Portal**: Organizes self-service into clean segmented tabs (*Overview*, *Progress & PRs*, *Guest Pass*, *Freeze*) so the mobile screen stays fast and uncluttered:
    - *Overview*: Current/best workout streak, weekly visit progress ring, live floor crowd tile, today's check-in button, recent visits, and dues.
    - *Progress & PRs*: One-tap quick-log form (weight, measurements, or lift PR), automatic personal-best highlight, and a crisp trend chart toggling between Body Weight and selected lift PRs.
    - *Guest Pass*: "Generate Guest Pass" button creates a crisp printable/shareable SVG QR pass with expiry date, copyable pass code, and redemption status history.
    - *Freeze*: Shows current plan expiry date, live preview of the new expiry date after freeze days, reason note, and pending/approved/declined request timeline.
  - **Owner / Manager / Trainer on Dashboard**:
    - *Dashboard Overview*: Adds a compact **Live Floor Crowd** card in the top row and enhances **At risk — may leave** to include streak context and zero-visit members alongside the existing WhatsApp nudge button. Adds a **Pending Freeze Requests** action card when any requests await review (one-tap Approve/Decline).
    - *Members & Member Profile*: Shows member streak summary and opens a quick **Progress & PRs** logging drawer so trainers can log measurements/lifts right on the gym floor.
    - *QR Check-In & Inquiries*: Adds a **Redeem Guest Pass** scanner/code input that validates single-use tokens server-side, marks the pass redeemed, and logs a ready-to-follow-up referral enquiry.
    - *Settings*: Adds configurable **Floor Capacity**, **Max Freeze Days**, and **Guest Pass Expiry Days**.

- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Retains the established **Black Demon Fitness** obsidian/crimson aesthetic with Liquid Glass depth and spatial hover/touch tilt on the Main Page, paired with crisp high-density workspace cards inside the Dashboard and Member Portal.
  - *Color Palette & Mood*: Uses existing Light & Dark semantic tokens (`--bg-canvas`, `--bg-card`, `--text-primary`, `--text-secondary`, `--border-subtle`) with high-intent crimson (`#E32636`) reserved for primary CTAs and active tab indicators. Semantic crowd & request states always pair color with explicit text labels (`Quiet` green, `Moderate` amber, `Busy` crimson).
  - *Typography & Hierarchy*: Keeps the existing display/body font pairing (`font-display` for hero/section titles with `text-wrap: balance`, clean sans body text) and applies `tabular-nums` / `font-mono-num` to every count, weight, lift PR, streak day, percentage, and date for rock-solid vertical alignment.
  - *Component Styling & Layout*: Zero-pill metadata using unboxed text separated by `·`; single-level card elevation with hairline borders; segmented button bars for interactive tab switching; touch targets ≥ 44px on mobile with bottom-dock spacing respected.

- **Interactive Feedback & Motion**:
  - Routine transitions (tab switches, drawer opens, button taps) settle in ≤ 200ms using GPU-composited `transform` and `opacity` properties and obey `prefers-reduced-motion`.
  - All views include clear **populated**, **empty** (with first-action button like *"Log your first PR"*), **loading**, and **inline error/toast** states.
  - Generating a guest pass, logging a PR, or approving a freeze immediately updates live views across connected devices via the existing real-time SSE sync.

---

## 3. Key Product Decisions & Trade-Offs

- **Real Check-In Occupancy vs. Estimated Schedule**
  - *Chosen Approach*: Compute real occupancy from QR/desk check-in timestamps within a configurable rolling window (default 75 minutes), paired with a 30-day average hourly curve when today is quiet or empty.
  - *Why*: Honest, live data without requiring expensive turnstile checkout sensors; always shows something helpful even early in the morning or on day one of launch.
  - *Alternatives Considered*: Static hardcoded schedule (rejected — misleading during real rush hours); mandatory check-out scanning (rejected — high friction for members leaving the floor).

- **Dedicated Self-Service Server Endpoints vs. Direct Client State Writes**
  - *Chosen Approach*: Keep `PUT /api/state` restricted to staff/admin, and add focused, authenticated Member Portal endpoints for logging own progress, creating a guest pass, and submitting a freeze request, plus staff-only endpoints for redeeming guest passes and approving/declining freezes.
  - *Why*: Ensures a logged-in member can never modify another member's data, forge unlimited guest passes, or self-approve a membership freeze.
  - *Alternatives Considered*: Opening `PUT /api/state` to members (rejected — weak access boundary).

- **Persisting Inside Existing Gym State Records**
  - *Chosen Approach*: Store `progressLogs`, `guestPasses`, and `freezeRequests` inside the existing versioned gym state store alongside `members`, `attendance`, and `referrals` (automatically syncing over SQLite/PostgreSQL, backups, and SSE updates with zero destructive migrations).
  - *Why*: Seamless compatibility with both SQLite and PostgreSQL deployments, instant real-time updates, and automatic inclusion in existing JSON backup exports.
  - *Alternatives Considered*: Creating separate SQL tables for every log type (rejected — unnecessary migration surface when records fit cleanly in the existing validated store).

- **Privacy-Safe Public Crowd Endpoint**
  - *Chosen Approach*: Public Main Page fetches an aggregate-only endpoint returning only status label, rounded occupancy percentage, rolling-window count bucket, capacity, and anonymous hourly averages—zero member names, IDs, or personal details.
  - *Why*: Visitors see live gym energy without exposing any private member attendance history.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    CLIENT SURFACES (React + Vite PWA)                   │
│                                                                         │
│  ┌──────────────────────┐  ┌──────────────────────┐  ┌───────────────┐ │
│  │   Main Landing Page  │  │     Member Portal    │  │ Owner / Staff │ │
│  │  • Live Crowd Glass  │  │  • Streaks & Crowd   │  │   Dashboard   │ │
│  │    Meter + Peak Bars │  │  • Progress & PRs    │  │ • Crowd Card  │ │
│  │  • Retention Teaser  │  │  • Guest Pass QR     │  │ • At-Risk +   │ │
│  │                      │  │  • Freeze Requests   │  │   Streak List │ │
│  └──────────┬───────────┘  └──────────┬───────────┘  │ • Freeze Queue│ │
│             │                         │              │ • Redeem Pass │ │
│             │                         │              │ • Trainer Log │ │
│             │                         │              └───────┬───────┘ │
└─────────────┼─────────────────────────┼──────────────────────┼─────────┘
              │ Public GET              │ Member-scoped POST   │ Staff POST/PUT
              │ (no PII)                │ (CSRF + ownership)   │ (role checked)
┌─────────────▼─────────────────────────▼──────────────────────▼─────────┐
│                   EXPRESS API & SECURITY BOUNDARY                       │
│  • Public aggregate crowd summary  • Scoped member record projection    │
│  • Member PR/body log API          • Single-use guest pass generator    │
│  • Member freeze request API       • Staff freeze approve/decline API   │
│  • Guest pass SVG QR renderer      • Staff atomic pass redemption API   │
│  • Audit logging & SSE live broadcast on every state mutation           │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ Optimistic revision locking
┌───────────────────────────────────▼─────────────────────────────────────┐
│           VERSIONED GYM STATE STORE (SQLite / PostgreSQL)               │
│  Existing: settings · members · attendance · payments · referrals       │
│  Added:    progressLogs · guestPasses · freezeRequests                  │
└─────────────────────────────────────────────────────────────────────────┘
```

### Data Model (New Record Collections & Settings)

| Record / Setting | Purpose | Key Fields |
|---|---|---|
| `settings.floorCapacity`, `settings.crowdWindowMinutes`, `settings.maxFreezeDays`, `settings.guestPassExpiryDays` | Configurable operational rules | Positive bounded integers with safe defaults (`35`, `75`, `30`, `7`) |
| `records.progressLogs` | Body stats & lift PR entries | `id`, `memberId`, `date`, `type` (`"weight"` / `"measurement"` / `"lift"`), `metricName`, `value`, `unit`, `reps`, `note`, `loggedBy`, `createdAt` |
| `records.guestPasses` | Single-use referral trial passes | `id`, `token`, `code`, `referrerMemberId`, `referrerName`, `guestName`, `guestPhone`, `status` (`"Active"` / `"Redeemed"` / `"Expired"` / `"Revoked"`), `createdAt`, `expiresAt`, `redeemedAt`, `redeemedBy` |
| `records.freezeRequests` | Membership pause workflow | `id`, `memberId`, `memberName`, `startDate`, `endDate`, `days`, `reason`, `status` (`"Pending"` / `"Approved"` / `"Declined"`), `createdAt`, `reviewedAt`, `reviewedBy`, `decisionNote` |

### Interactive Component & State Mapping

- **Live Floor Crowd Meter (Public + Portal + Dashboard)**: Polls the aggregate endpoint on load (plus manual refresh and live SSE trigger when signed in). Cleanly handles closed/empty gym states by showing `Quiet` with the 30-day average hourly bar strip.
- **Streak Calculation Utility**: Shared pure function computing `currentStreak` (consecutive check-in days ending today or yesterday so members don't lose a streak before their workout), `bestStreak`, `visitsThisWeek`, and `daysSinceLastVisit`.
- **Progress & PR Charting**: Interactive Recharts area/line chart filtered by metric (*Body Weight*, *Bench Press*, *Squat*, *Deadlift*, *Waist*, etc.) with live validation (positive finite numeric bounds) and inline personal-record highlight whenever a new entry beats the member's prior max.
- **Guest Pass QR Flow**: Generates a cryptographically random pass token and readable short code, renders a real SVG QR pass server-side (validating target URLs), and lets front-desk staff redeem by scanning or pasting the code—atomically marking it redeemed and adding a linked enquiry & referral row inside a single revision-checked transaction.
- **Freeze Approval Flow**: Validates no overlapping active freeze and enforces `maxFreezeDays`. Upon approval, atomically sets `member.frozen = true` (or schedules the pause), records `frozenReason` and `frozenAt`, shifts `member.endDate` forward by the approved days, logs an audit entry, and broadcasts via SSE.

### Key Security Safeguards

- **Strict Ownership & Role Enforcement**: Members can only read and submit their own progress logs, guest passes, and freeze requests; only authorized staff/owners can approve freezes or redeem guest passes.
- **Zero Personal Data on Public Crowd Route**: The public floor crowd meter returns only anonymous aggregate counts, percentage, status label, and hourly averages.
- **Validated Single-Use Tokens & Transactions**: Guest pass codes are generated with cryptographic randomness and redeemed atomically under optimistic revision locking so a pass can never be redeemed twice; all inputs are strictly validated and rate-limited.
