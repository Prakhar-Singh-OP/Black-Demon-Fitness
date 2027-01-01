# Staff & Member Role Access Enhancement

Make inviting, managing, and sharing role-based access effortless by putting login/invite buttons directly on the **Staff** and **Members** pages, adding **per-staff custom tab toggles** on top of fixed role presets, and adding one-tap **WhatsApp invite sharing**.

## User Review & Critical Decisions

> [!IMPORTANT] Confirmed preferences from your answers are locked in below. Review and approve to start implementation.

- **Direct Invite & Login Controls (Confirmed)**: Add invite and access actions directly inside the **Staff** and **Members** pages (in addition to Settings → Staff Accounts), so Owners can onboard anyone from the screen they are already working on.
- **Role Presets + Custom Tab Toggles (Confirmed)**: Keep the 6 built-in role presets (`Owner`, `Manager`, `Trainer`, `Front Desk`, `Accountant`, `Member`) and add per-staff **Access** toggles allowing the Owner to enable or disable individual sidebar tabs for each staff member.
- **WhatsApp Invite Sharing (Confirmed)**: Add a **Share on WhatsApp** button alongside **Copy Link** whenever an invite link is created or viewed, using a pre-filled welcome message.

## 1. Overview & Core Concept

- **What It Does**:
  - **Staff page**: Shows both the gym staff directory and each person's real login status (`Active`, `Pending invite`, or `No login`), with quick buttons for **+ Add Staff** (optionally creating a 48-hour invite right away), **Invite / Share**, **Access** (custom tab toggles), **Role** dropdown, and **Activate / Deactivate**.
  - **Members page**: Adds a **Portal Login** button per member row (and inside Member Details) so staff can immediately create or re-share a linked **Member Portal** invite link, with clear status indicators (`Portal active`, `Invite sent`, `No login`).
  - **Member onboarding**: Invited staff and members open `/login?invite=...`, set their password (or link Google / add a Passkey later), and immediately land in a workspace scoped strictly to their role and custom tab overrides.
- **Target Audience / Persona**: Gym Owners managing multi-role teams (managers, trainers, front desk, accountants) and inviting members into their self-service portal.
- **Key Value**: Removes friction from navigating back and forth to Settings, gives Owners fine-grained control over what each staff member sees and edits, and delivers invites over WhatsApp where Indian gym staff and members respond fastest.

## 2. User Experience & Visual Design

- **Key User Flows**:
  1. *Onboarding a Staff Member*: Owner opens **Staff** → clicks **+ Add Staff** (or **Invite** next to an existing staff entry) → enters email & picks role preset (e.g., Trainer) → optionally tweaks tab toggles → creates 48-hour link → clicks **Share on WhatsApp** or **Copy Link**.
  2. *Customizing Staff Access*: Owner clicks **Access** on any active staff row → sees grouped checkboxes matching the sidebar (`OVERVIEW`, `MONEY`, `TRAINING`, `TEAM`, `AUTOMATION`, `ACCOUNT`) pre-filled from their role preset → toggles individual tabs on/off → clicks **Save Access**. The staff member's sidebar updates on their next reload or live session sync.
  3. *Inviting a Gym Member*: Owner opens **Members** → clicks the **Portal Login** icon/button on a member row → confirms email → generates a member-linked 48-hour invite → clicks **Share on WhatsApp** (opens pre-filled `wa.me` message with the member's phone number and invite link) or **Copy Link**.
  4. *Accepting an Invite*: Recipient opens the link → lands on the existing unified **Accept Invitation** screen → creates their password (or sets up Google / Passkey afterward) → enters only their permitted workspace.
- **Visual Identity & Theme**:
  - Uses the existing **Black Demon Fitness** dual appearance system (`Light` crisp slate/white & `Dark` obsidian/crimson neumorphism).
  - Follows the exact **Staff** table layout (`Name / Email`, `Role` selector, `Access` status badge, inline `Access`, `Invite`, and `Status` actions) without removing any existing tabs or features.
  - Consistent semantic colors for login states (accessible green for Active, amber for Invite Pending, muted slate for No Login) and crimson accent buttons.
- **Interactive Feedback & Motion**:
  - Instant inline validation for emails and phone numbers, copy-to-clipboard confirmation toasts, clear modal feedback when an invite link expires in 48 hours, and graceful empty states when no staff accounts or pending invites exist.

## 3. Key Product Decisions & Trade-Offs

- **Store Custom Tab Overrides on the Server User Record**
  - *Chosen Approach*: Persist an optional `allowed_tabs` JSON list per user in the server database (SQLite and PostgreSQL compatible) alongside the existing `role` field. When `allowed_tabs` is unset (`null`), the user automatically inherits their role's default preset tabs; when set, it acts as their exact allowed list.
  - *Why*: Keeps permissions authoritative on the server, works across devices, and keeps existing accounts seamlessly compatible without breaking current behavior.
  - *Alternatives Considered*: Storing toggles only in client state was rejected because it would not enforce permissions across devices or API calls.
- **Reuse the Existing 48-Hour Single-Use Invite System**
  - *Chosen Approach*: Keep all invite links single-use, hashed in the database, and expiring in 48 hours—simply exposing invite creation, pending invite display, and WhatsApp sharing directly on the Staff and Members views.
  - *Why*: Zero password sharing over chat and safe recovery if a link is forwarded or forgotten.
- **Honest WhatsApp Sharing via `wa.me` + Copy Link**
  - *Chosen Approach*: Generate a pre-filled `https://wa.me/<phone>?text=...` button (and fallback without phone number if missing so the Owner can pick a contact in WhatsApp), alongside the **WhatsApp Center** draft option and one-click **Copy Link**.
  - *Why*: Works immediately even before Meta Cloud API credentials are configured, with zero fake "sent" states.

## 4. Technical Architecture & Data Strategy

```
┌─────────────────────────────────────────────────────────────────────┐
│                          Frontend (React)                           │
│                                                                     │
│  ┌────────────────┐  ┌────────────────┐  ┌───────────────────────┐  │
│  │   Staff View   │  │  Members View  │  │ Settings → Accounts   │  │
│  │ • Role select  │  │ • Portal Login │  │ • Full account list   │  │
│  │ • Access modal │  │   button/modal │  │ • Shared Invite modal │  │
│  │ • Invite modal │  │ • Status chip  │  │ • Pending invites     │  │
│  └───────┬────────┘  └───────┬────────┘  └───────────┬───────────┘  │
│          └───────────────────┼───────────────────────┘              │
│                              ▼                                      │
│          ┌──────────────────────────────────────────┐               │
│          │   Shared Invite & Access Modal / Utils   │               │
│          │  • Copy link  • WhatsApp share (wa.me)   │               │
│          │  • Grouped tab toggles vs role presets   │               │
│          └───────────────────┬──────────────────────┘               │
│                              ▼                                      │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │  AppShell Sidebar & Session State                             │  │
│  │  Filters NAV_ITEMS using server-returned role + allowedTabs   │  │
│  └───────────────────────────┬───────────────────────────────────┘  │
└──────────────────────────────┼──────────────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     Express Backend (/api/*)                        │
│                                                                     │
│  • GET  /api/session     → returns user { role, allowedTabs }       │
│  • GET  /api/users       → returns accounts, allowedTabs, invites   │
│  • POST /api/invites     → creates hashed 48h invite (+ allowedTabs)│
│  • PATCH /api/users/:id  → updates active status, role, allowedTabs │
│  • PUT  /api/state       → enforces role + allowedTabs data scoping │
│  • POST /api/invites/accept → copies invite's allowedTabs to user   │
└──────────────────────────────┬──────────────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────────────┐
│                SQLite / PostgreSQL (users & invites)                │
│   • users.allowed_tabs (nullable JSON array of tab IDs)             │
│   • invites.allowed_tabs (nullable JSON array of tab IDs)           │
└─────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State**:
  - Add a nullable `allowed_tabs` text column (auto-migrated cleanly for both SQLite and PostgreSQL) on `users` and `invites`.
  - Keep a single shared constant map of role presets and valid sidebar tab keys so the UI toggles and backend validator stay strictly in sync.
  - Extend `/api/users` response (and member portal account summary) with non-sensitive account status (`id`, `email`, `name`, `role`, `member_id`, `active`, `allowedTabs`, `google_linked`, pending invite expiry) so the Staff and Members screens show accurate login badges.
- **Interactive Component & State Mapping**:
  - **Staff View**: Fetches accounts and pending invites; lets Owner add a staff directory record, change a staff user's role preset, open the **Access** modal to toggle tabs on/off (with **Reset to role default** button), create/copy/WhatsApp-share an invite link, and activate/deactivate login access.
  - **Members View**: Displays a compact portal login status dot/badge for each member and a **Portal Login** action button that opens the shared Invite modal pre-filled with that member's name, email (if saved), phone number (for WhatsApp), and linked `memberId`.
  - **AppShell Sidebar**: Checks `user.allowedTabs` (when provided) to decide which navigation items are visible; falls back to the role preset when `allowedTabs` is `null` or for `admin` (Owner always retains full access including **Settings**).
- **Security Safeguards**:
  - Only authenticated **Owner (`admin`)** sessions with valid CSRF protection can create invites, change roles, toggle custom `allowedTabs`, or deactivate accounts; an Owner cannot lock themselves out or revoke their own admin access.
  - All invite tokens remain cryptographically random, stored only as SHA-256 hashes, single-use, and auto-expiring after 48 hours; `allowedTabs` inputs are strictly validated against the known tab allowlist and written using parameterized SQL queries.
  - Backend `/api/state` read/write scoping honors custom tab overrides safely (preventing member accounts from ever mutating gym state, and restricting staff records writes to modules mapped to their permitted tabs).
