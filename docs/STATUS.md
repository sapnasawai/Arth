# Arth — Status and handover

> The one place for **what is true right now**: what's built, what's in flight, what's undecided, what's known to be wrong. Read it at the start of every session; update it at the end (the `/handover` skill does this). Stable rules live in `CLAUDE.md`; decisions in `docs/adr/`.
>
> Last updated: 2026-12-29

## 1. Where the product is

- **On `main` (PRs #1–#45, all merged by 2026-12-29):** the whole MVP in `PRODUCT_BRIEF.md` §5 except CSV import (deferred).
  - Quick-add with back-dating, a transactions list with search and filters, edit and delete.
  - Income, kept out of spend and budgets. **Transfers** between your own accounts (F1, migration 6).
  - Budgets, overall and per category. Recurring bills (F2/F3 fixed). Accounts.
  - **Today's pocket** (`src/core/todayPocket.ts`, `FINANCIAL_DOMAIN.md` §4a): a daily allowance fixed for the IST day.
  - Monthly summary, insights and analytics charts. Category rules learned from corrections (migration 5).
  - Android notification capture with a review list. App lock (biometric or PIN). `FLAG_SECURE` in release builds.
  - First-run onboarding. Settings: theme, hide amounts, capture, accounts, bills, rules, export to CSV, delete all data.
  - **Pocket design system** (ADR 0008, proposed): jade/marigold tokens, Lucide icons via `react-native-svg`, the Pocket arc, a raised Add tab button, grouped lists on every screen.
- **Engineering system** (#32): CI runs typecheck, lint, format check, tests, an Android build and a secret scan. A risk gate decides from the changed files whether a PR needs `owner-approved`. See `ENGINEERING_WORKFLOW.md` §4.
- **Open for review (2026-12-29):**
  - **#46: accessibility and UI release pass.** It covers all 68 audit findings that apply, including the three release blockers: the bottom safe area, the keyboard covering Save on Android 11+, and invisible input borders.
  - **#48: release assets:**
    - the Pocket-arc app icon (adaptive and monochrome on Android, 1024 px on iOS);
    - jade launch screens;
    - `INTERNET` removed from release builds;
    - a privacy policy and Play listing drafts in `docs/release/`.
- **Platforms:**
  - Android is verified on the Android 15 emulator, including dark mode at 2× font.
  - The iOS simulator can't scroll for our tooling and doesn't enforce Face ID, so **app lock and analytics below the fold still need a real iPhone**.
- **No** backend, cloud resources, real users or real data.

## 2. Waiting on the owner

| #   | Decision                                                            | Context                                                                                                                                                                                     | Since      |
| --- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| O2  | Accept ADR 0005 (automatic capture)                                 | Direction agreed in principle. Its regulatory claims are unverified (see `research/REGULATORY_REGISTER.md`).                                                                                | 2026-12-19 |
| O4  | Approve the planning docs                                           | `PRODUCT_BRIEF`, `TECHNICAL_ARCHITECTURE`, `ENGINEERING_WORKFLOW`, `SECURITY_BASELINE`, `AI_ENGINEERING` and `LEARNING_ROADMAP` all still say "Draft for approval".                         | 2026-11-30 |
| O14 | **Owner action:** real-format coverage                              | Can the owner provide **format templates** from their own phone, rewritten with fake amounts and names, so the parser knows real layouts? Real notification text must never enter the repo. | 2026-12-25 |
| O15 | Accept ADR 0009 (end-to-end encrypted sync) and the backend roadmap | `docs/BACKEND_ROADMAP.md` §5 lists decisions B1–B5. Recommended: launch v1 local-only, then encrypted backup file, then sync.                                                               | 2027-01-02 |

## 3. Owner decisions not yet reflected in the docs they affect

Until now these lived only in Claude's machine-local memory. They're recorded here so they survive a lost laptop or a new tool.

- **2026-12-12, core aim:** make people aware of every spend, even ₹10–20, and become one place for all their money. Order of work: quick-add → transactions list → settings (budget, theme, privacy, export, delete) → app lock → small-spend insights.
- **2026-12-12, auth "Option A":** a local app lock (biometric/PIN) now. Real sign-in arrives with the backend, built behind an interface so Cognito can slot in later.
- **2026-12-12, capture without restrictions:** automatic capture must not trigger App Store or Play restrictions, so there's no `READ_SMS`. The owner is interested in "Pay via Arth" (UPI hand-off). This became ADR 0005 (PR #16).
- **2026-12-12, app ID:** `in.arthapp.app` (already in `CLAUDE.md`).
- **2026-12-12, tooling:** `agent-device` (pinned version, run via `npx`) is approved as a dev tool for driving simulators. It is not a project dependency.
- **2026-12-19, recurring bills (F2 direction)**:
  - A bill is "paid" only when the user confirms it. Automatic matching to a transaction may come later, as a suggestion the user must confirm.
  - Unpaid bills stay committed until the end of the month, and show as overdue after their due date.
  - Store the bill's expected amount and the amount actually paid separately, and show any difference clearly.
  - Monthly bills only, for the first version.
  - A bill payment counts toward the overall budget and the bill's category, and is never counted twice.
  - These become an ADR when the fix is designed.
- **2026-12-25, Scan & Pay paused (O10 → option c):**
  - NPCI's UPI Consolidated Circular bars intent payments to P2P QRs and to offline non-verified merchants (cl. 7.9). See `research/REGULATORY_REGISTER.md` R7.
  - The owner chose to **pause Scan & Pay** and make **Android notification capture** (ADR 0005 step 2) the next automatic feature.
  - The camera/QR library decision (former O1) is no longer needed for now.
  - `buildUpiPaymentUrl` stays unwired.
  - Step 2 starts with `/research` on Play's notification-access rules (P5), then a design ADR.
- **2026-12-25, notification capture design (ADR 0006 accepted with Claude's recommendations):**
  - **O11:** captured spends wait in a review list for a one-tap confirm, and count in no total until confirmed. Revisit auto-add once the parser has proven accurate.
  - **O12:** a Keystore-encrypted native queue, parsed in TypeScript when the app opens.
  - **O13:** the first version reads only Google Pay, PhonePe, Paytm and BHIM. Package names were verified on Google Play on 2026-12-25.
  - **O14:** the owner will provide format templates with fake values. Until then, the parser's phrasings are assumptions.
- **2026-12-26, recurring bills (F2 fixed):** O5–O9 were decided with Claude's recommendations, because the owner asked for continuous delivery without approval stops. The owner may override any of them. Details are in `FINANCIAL_DOMAIN.md` F2. In short: no carry-over (O5); late payments count when the money moved (O6); partial payment = paid, with the difference shown (O7); a paid month keeps its expected amount (O8); "Mark paid" can link an existing spend (O9).
- **2026-12-27, AI orchestration plan accepted ("go with recommendations"):** a coordinator session plus parallel implementation agents in worktrees, with independent financial and security reviewers. Branch protection now requires CI. Controlled auto-merge applies to low-risk PRs only, decided by file paths, and Claude never merges. Recorded in `AI_ENGINEERING.md` and `ENGINEERING_WORKFLOW.md`.
- **2026-12-27, overnight build decisions** (each flagged in its PR; the owner may override):
  - The "Always use" rule toggle always starts off.
  - Income can't be put into a credit card.
  - Rules never rewrite saved spends.
  - Theme and hide-amounts use the existing `settings` table.
  - Hide-amounts fails closed and re-masks when you return to the app.
- **Lesson:** prefer unstacked PRs. Stacked PRs #5–#7 merged into their base branches and needed recovery PR #8 (already in `CLAUDE.md`).

## 4. Documentation conflicts

All five were resolved by the owner on 2026-12-19. The document changes are in their own PR, branch `docs/resolve-doc-conflicts`. They're kept here as a record.

| #   | Conflict                                                                                                 | Resolution                                                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | The MVP said "sign up, sign in", but the owner chose a local app lock now and accounts later (Option A). | MVP = local app lock; sign-in comes with the backend. `PRODUCT_BRIEF.md` §5 updated.                                                                    |
| C2  | The MVP excluded "payments of any kind", but ADR 0005 (PR #16) adds Scan & Pay.                          | ADR 0005 kept. The brief now separates payment **initiation** (hand-off to the user's UPI app) from **processing** (never Arth). R7 remains unverified. |
| C3  | The brief's MVP centred on CSV import, while the owner's order of work centres on fast manual capture.   | CSV import stays planned but is marked **deferred**. Quick-add and transaction tracking come first.                                                     |
| C4  | The architecture "Current state" was stale: ADRs, placeholder tabs, CI steps, `.nvmrc`, tests.           | Corrected from the repository state on 2026-12-19.                                                                                                      |
| C5  | `README.md` was the React Native template.                                                               | Replaced with a short project introduction.                                                                                                             |

## 5. Known issues

Details and reasoning are in `FINANCIAL_DOMAIN.md` §5.

| #   | Issue                                                                                  | Effect                              | Status                                                                          |
| --- | -------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------- |
| F1  | No transfer between your own accounts (ATM withdrawal, wallet top-up, card bill).      | Spend or income is counted twice    | **Fixed**: transfers between own accounts (migration 6, ADR 0007 proposed)      |
| F2  | Bills dropped out on their due day whether or not they were paid.                      | Safe-to-spend overstated            | **Fixed** (#27)                                                                 |
| F3  | A bill due on day 29–31 never came due in shorter months.                              | Stayed "upcoming"                   | **Fixed** (#27)                                                                 |
| F4  | "Total available balance" is a typed-in start plus logged entries, not a bank balance. | Users may trust it as real          | **Fixed**: Home shows "Balance · Estimated from what you've logged"             |
| F5  | A refund lowers spending in the month it arrives. A month can show negative net spend. | Month comparisons are skewed        | Design choice, shown as "refunded" everywhere. Still to confirm with the owner. |
| —   | Real notification formats are assumed (O14).                                           | Capture may miss real notifications | Waiting on the owner                                                            |
| —   | App lock unverified on a real iPhone.                                                  | iOS lock behaviour unknown          | Needs the owner's phone                                                         |

## 6. Next steps (proposed)

1. **Owner:** review and merge #46, then the release-assets PR. Both need `owner-approved`: they touch `src/ui`, `android/`, `ios/` and `scripts/`.
2. **Owner:** set up Play release signing (upload key + Play App Signing). Claude never handles the keystore. Then follow the internal-testing checklist in `docs/release/PLAY_LISTING.md`.
3. **Owner:** fill in the `‹…›` placeholders in `docs/release/PRIVACY_POLICY.md` (developer name, contact) and host it at a public URL. Get it reviewed for DPDP (R1).
4. Real-iPhone checks: app lock, analytics, VoiceOver announcements.
5. O14: the owner's notification format templates, so the parser can be trusted.
6. Follow-ups:
   - the Budgets per-day figure versus the Home pocket;
   - iOS `NSURLIsExcludedFromBackup`;
   - accept or revise ADRs 0007 and 0008;
   - restore the emulator storage threshold.
7. Later: backend, sign-in and sync, planned in `docs/BACKEND_ROADMAP.md` (R0–R8) and ADR 0009 (proposed). Local-first stays the default.

## 7. Last session handover

**2026-12-29: release readiness.**

- #43 (Pocket foundation), #45 (Pocket screens) and #44 (Pocket Home) were merged by the owner. Eight merged worktrees and their local branches were removed.
- A read-only audit found 68 accessibility and UI issues. Three agents fixed them in parallel worktrees (`fix/a11y-a/b/c`), merged into `fix/a11y-release-pass` → **#46**.
- Found on the device and fixed:
  - Android 15 doesn't resize edge-to-edge windows for the keyboard, so the Save button was hidden.
  - `useKeyboardHeight` now measures from the keyboard's top edge.
- Release assets are on `chore/release-assets`. The icon is drawn by `scripts/generate-icons.swift` (CoreGraphics, no dependency); the Desktop has a copy of the icon.
- Worktrees still present:
  - owner/other sessions: `Arth` and `Arth-post-merge` (untouched);
  - this session: `Arth-capture` (agent-device runs), `Arth-release` (#46), `Arth-a11y-a/b/c` (merged into #46; remove after merge), `Arth-assets`, `Arth-docs`.
