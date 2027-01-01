# Post-Payment Google Review Prompt (Member Portal)

Add an animated, rating-routed review card that appears automatically in the Member Portal immediately after a member completes a fee payment or submits a membership renewal request. Happy members (4–5 stars) are guided straight to Google Reviews, while lower ratings (1–3 stars) stay private so the front desk can follow up and resolve concerns.

## User Review & Critical Decisions

> [!IMPORTANT]
> The core experience below follows the choices you confirmed earlier. Please review and let me know if you want any adjustments before implementation begins.

- **Confirmed — Trigger Point**: Show the review prompt right after a Member Portal **PhonePe fee payment completes** or a **membership renewal request is sent**.
- **Confirmed — Smart Rating Routing**: **1–3 stars** open a private feedback form delivered to the gym team's Engage inbox; **4–5 stars** direct the member to your public Google Reviews page.
- **Confirmed — Presentation**: Present an **animated star-rating card** immediately after the payment or renewal succeeds, with a clear option to dismiss ("Maybe later").
- **Recommended Default — Manual UPI QR Payments**: Because scanning the static UPI QR code happens inside external apps (GPay, PhonePe, Paytm) without an automatic callback, include a quiet secondary link right beneath the QR payment area (`"Already paid? Share your rating"`) so UPI payers can access the same review card without needing staff confirmation first.
- **Recommended Default — Member Identity & Privacy Consent**: Prefill nothing hidden—give members an option to keep 1–3 star feedback anonymous or share their member name/phone with an explicit privacy consent checkbox, matching the gym's existing DPDP-compliant review flow.

## 1. Overview & Core Concept

- **What It Does**: Captures member sentiment at the highest-engagement moment—right after paying dues or renewing a plan—using a tactile, animated 5-star card that routes promoters to Google Reviews and keeps constructive feedback private.
- **Target Audience / Persona**: Active gym members paying fees or renewing plans inside the self-service Member Portal on mobile, tablet, or desktop. Staff previewing the portal can also see and test the card after triggering a renewal.
- **Key Value**: Boosts verified public Google Review volume effortlessly while catching billing, facility, or trainer issues privately before they turn into negative public reviews.

## 2. User Experience & Visual Design

- **Key User Flows**:
  1. **After Online Fee Payment (PhonePe Return)**:
     - Member pays pending dues via PhonePe and returns to the Member Portal with a verified `COMPLETED` order status.
     - An animated review card slides/scales smoothly into focus once the payment status is confirmed (skipped automatically for `FAILED`, `PENDING`, or canceled payments).
     - Each completed order ID is remembered locally so refreshing the page never re-opens the prompt repeatedly.
  2. **After Renewal Request**:
     - Member picks a plan under **ID Card & Renew** and submits a renewal request using the existing animated send button.
     - Once the request succeeds and the button finishes confirming, the animated star-rating card appears with the renewed plan name for context.
  3. **Choosing a Rating (Smart Routing)**:
     - **4 or 5 stars**: Card smoothly reveals a warm thank-you state with a prominent **Review us on Google** button (opens safely in a new browser tab via a standard external link so it works reliably everywhere, including embedded previews). If the gym owner has not configured a Google Review URL in Settings yet, the card shows a gracious thank-you confirmation without a broken link.
     - **1, 2, or 3 stars**: Card expands into a concise private feedback form asking what could be better, with a short comment field (minimum 3 characters), an optional toggle/fields for name and phone (requiring privacy consent only when personal contact details are included), and the existing animated send button.
     - **Completion & Dismissal**: Submitting private feedback displays a clear confirmation state and auto-closes smoothly or offers a **Done** button. Members can dismiss the card at any time using **Maybe later**, the close button, clicking the backdrop, or pressing `Escape`.

- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Focused, high-contrast athletic minimalism—consistent with the existing Black Demon Fitness Member Portal rather than a generic pop-up.
  - *Color Palette & Mood*: Uses the portal's existing theme tokens (`--bg-elevated`/`--bg-inset`, `--border-subtle`, `--text-primary`, `--text-secondary`, `--text-muted`) with crimson `#E32636` reserved for primary actions and subtle accent focus, keeping full compatibility across both light and dark modes.
  - *Typography & Hierarchy*: Bold condensed uppercase display heading (`font-display`) paired with clean, readable body copy and crisp hairline separation—avoiding cluttered pill badges, floating sparkler decorations, or nested bordered cards inside cards.
  - *Component Styling & Layout*: Centered responsive card/modal overlay on desktop and tablet with comfortable bottom breathing room on mobile (`>= 44px` touch targets, `focus-visible` outlines, smooth reduced-motion compliance).

- **Interactive Feedback & Motion**:
  - Reuses the animated **PeekRating** 5-star picker (tactile hover/tap lift and expressive rating label feedback) and the animated **FoldSend** button for private feedback submission.
  - Entrance and step-transition animations use GPU-friendly `transform` and `opacity` transitions only, respecting `prefers-reduced-motion`.
  - Clear inline validation messages for short comments or missing consent when sharing name/phone, plus friendly retry messaging if the network request fails or hits rate limits.

## 3. Key Product Decisions & Trade-Offs

- **Reuse the Existing Review Router Backend**:
  - *Chosen Approach*: Send ratings through the existing public review routing endpoint, adding only an allowlisted source tag (`Member Portal`) so gym owners can distinguish post-payment feedback from counter QR feedback.
  - *Why*: Eliminates duplicated validation, rate-limiting, Engage inbox storage, and Google URL safety checks.
  - *Alternatives Considered*: Creating a separate member-only review endpoint was passed over because it would duplicate the exact same rating-routing rules and Engage storage format.

- **One-Time Per-Order Prompt Memory**:
  - *Chosen Approach*: Record dismissed or completed PhonePe order IDs in browser storage so a page refresh after returning from PhonePe does not pop the card back up endlessly.
  - *Why*: Respects member attention while ensuring genuine new payments or renewals always trigger the prompt.
  - *Alternatives Considered*: Prompting on every visit to the Member Portal would quickly feel intrusive and cause prompt fatigue.

- **Safe New-Tab Link for Google Reviews**:
  - *Chosen Approach*: Render the 4–5 star Google destination as a standard external anchor link opening in a new tab with `noopener noreferrer`.
  - *Why*: Works reliably across mobile browsers, desktop tabs, and embedded preview iframes where programmatic pop-up calls are blocked.
  - *Alternatives Considered*: Automatic redirect timers were skipped so members stay in control of leaving the payment confirmation screen.

- **Privacy-Safe Private Feedback**:
  - *Chosen Approach*: Let members submit 1–3 star feedback anonymously by default, or attach their name and phone only after checking the privacy consent box.
  - *Why*: Preserves trust and matches existing DPDP consent enforcement already built into the backend.

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

- **Architecture & Component Diagram**:

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                         Member Portal Session                           │
│                                                                         │
│  ┌────────────────────────┐   ┌───────────────────┐   ┌──────────────┐  │
│  │ PhonePe Return Handler │   │ Renewal Request   │   │ Static UPI   │  │
│  │ (?phonepeOrder=... ->  │   │ Action (ID Card   │   │ QR Secondary │  │
│  │  status === COMPLETED) │   │ & Renew Tab)      │   │ Trigger Link │  │
│  └───────────┬────────────┘   └─────────┬─────────┘   └──────┬───────┘  │
│              │                          │                    │          │
│              └──────────────────────────┼────────────────────┘          │
│                                         ▼                               │
│                   ┌──────────────────────────────────────────┐          │
│                   │    Post-Payment Review Card (Overlay)    │          │
│                   │  • Trigger Context (Payment / Renewal)   │          │
│                   │  • Animated Star Picker (PeekRating)     │          │
│                   │  • Dismiss / Escape / Backdrop Handling  │          │
│                   └────────────────────┬─────────────────────┘          │
│                                        │                                │
│                        ┌───────────────┴───────────────┐                │
│                        ▼                               ▼                │
│            ┌───────────────────────┐       ┌─────────────────────────┐  │
│            │   4–5 Stars Branch    │       │    1–3 Stars Branch     │  │
│            │ • Google Review CTA   │       │ • Short Comment Field   │  │
│            │   (safe new-tab link) │       │ • Optional Name / Phone │  │
│            │ • Missing-URL fallback│       │ • Privacy Consent Check │  │
│            └───────────┬───────────┘       │ • FoldSend Submit       │  │
│                        │                   └────────────┬────────────┘  │
└────────────────────────┼────────────────────────────────┼───────────────┘
                         │                                │
                         └───────────────┬────────────────┘
                                         ▼
                       ┌──────────────────────────────────┐
                       │   Existing Review Router API     │
                       │  • Rate limit & star validation  │
                       │  • Reads gym Google Review URL   │
                       │  • Tags source ("Member Portal") │
                       │  • Enforces privacy consent      │
                       └─────────┬──────────────┬─────────┘
                                 │              │
                     4–5 Stars   ▼              ▼   1–3 Stars
               ┌─────────────────────┐    ┌──────────────────────────┐
               │ External Google     │    │ Gym Records & Activity   │
               │ Reviews Page        │    │ Feed (Engage Review Tab) │
               └─────────────────────┘    └──────────────────────────┘
```

- **Data Model & State**:
  - **Prompt State**: Holds whether the review card is open, its trigger label (`"payment"` or `"renewal"`), optional context label (e.g., renewed plan name or paid amount), selected star rating (`0–5`), flow step (`"rate"` / `"google"` / `"feedback"` / `"done"`), private feedback fields (`comment`, `includeDetails`, `memberName`, `phone`, `consentAccepted`), and inline validation/submission error state.
  - **One-Time Guard**: Stores already-seen completed PhonePe order IDs in browser `localStorage` (scoped safely with try/catch) so returning from payment prompts once per transaction.
  - **Persisted Review Records**: Reuses the existing `records.reviews` array inside gym state on the server. Adds an optional source value (`"Member Portal"`) alongside `"Counter QR"` so staff can see where each private feedback entry came from.
  - **Gym Setting**: Reads the existing `settings.googleReviewUrl` (also returned cleanly by the review routing endpoint for 4–5 star ratings).

- **Interactive Component & State Mapping**:
  - **PhonePe Order Check**: When the app detects a `phonepeOrder` query param for a signed-in user and the verification call returns `COMPLETED`, if that order ID has not been marked seen yet, it switches to the Member Portal view (for members) and passes the verified order event into the portal to open the review card. Dismissing or completing the card records the order ID as seen.
  - **Plan Renewal Success**: When a member submits a renewal request and the API returns success, the portal captures the plan name and opens the animated review card shortly after the send animation confirms.
  - **UPI QR Helper Link**: Clicking `"Already paid? Share your rating"` below the scan-and-pay QR opens the exact same review card immediately with payment context.
  - **Rating Selection**: Picking 1–3 stars requests the private feedback form state with inline validation (`comment.trim().length >= 3`; `consentAccepted === true` if name or phone is provided). Picking 4–5 stars fetches the live Google Review URL from the backend and presents the direct **Review on Google** link (or a gracious thank-you state if unset).
  - **Error Recovery**: Failed network calls or HTTP 429 rate-limit responses surface a clear inline message without clearing the member's typed feedback, allowing safe retry with the same button.

- **Key Sequences & Integrations**:
  - **4–5 Star Flow**: Star tap → `POST /api/public/review` (`{ stars, source: "Member Portal" }`) → returns safe `googleReviewUrl` → displays **Review on Google** anchor button + **Done**.
  - **1–3 Star Flow**: Star tap → shows private feedback form → submit via `FoldSend` → `POST /api/public/review` (`{ stars, comment, memberName?, phone?, consentAccepted?, source: "Member Portal" }`) → server persists record into Engage Reviews and logs activity → displays confirmation state.
  - **No Additional External Services**: No new API keys, packages, or database migrations are required; everything builds cleanly on the existing review router, Engage inbox, and UI components.
