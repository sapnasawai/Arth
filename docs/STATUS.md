# Arth — Status and handover

> The one place for **what is true right now**: what's built, what's in flight, what's undecided, what's known to be wrong. Read it at the start of every session; update it at the end (the `/handover` skill does this). Stable rules live in `CLAUDE.md`; decisions in `docs/adr/`.
>
> Last updated: 2026-12-19

## 1. Where the product is

- **Built and merged (PRs #1–#23):** project foundation and CI; navigation shell (ADR 0001); design system (`src/ui`); domain core (`src/core`: paise, IST dates, daily allowance, summaries); dashboard; encrypted on-device storage (ADR 0004); quick-add expense; Transactions screen grouped by day with search; edit and delete spends; UPI QR core (#16, Scan & Pay paused); notification-capture parser, storage and review logic (#23, ADR 0006).
- **Merged:** notification capture B1, the Android listener and encrypted queue (#24).
- **In progress:** B2 (`feat/capture-review`): consent screen, review list, Settings screen and a Home "to review" card. After that: budgets, bills, accounts, categorisation rules, monthly summary, export and delete, and app lock (owner asked on 2026-12-26 for continuous delivery).
- **Platforms:** every UI PR so far was verified on the Android emulator and the iOS simulator.
- **No** backend, cloud resources, real users or real data.

## 2. Waiting on the owner

| # | Decision | Context | Since |
|---|---|---|---|
| O2 | Accept ADR 0005 (automatic capture) | Direction agreed in principle. Its regulatory claims are unverified (see `research/REGULATORY_REGISTER.md`). | 2026-12-19 |
| O4 | Approve the planning docs | `PRODUCT_BRIEF`, `TECHNICAL_ARCHITECTURE`, `ENGINEERING_WORKFLOW`, `SECURITY_BASELINE`, `AI_ENGINEERING` and `LEARNING_ROADMAP` all still say "Draft for approval". | 2026-11-30 |
| O5 | F2: bills unpaid at month end | Does last month's unpaid bill carry into the new month as overdue, or end with the month? | 2026-12-19 |
| O6 | F2: late payment | A November bill paid on 3 December: which month's budget does it count in? | 2026-12-19 |
| O7 | F2: partial payment | If ₹9,500 of a ₹10,000 bill is paid, is the bill paid, or is ₹500 still committed? | 2026-12-19 |
| O8 | F2: changing a bill's amount | If the expected amount changes mid-month, does an already confirmed payment keep the amount it was matched against? | 2026-12-19 |
| O9 | F2: a spend already logged | A user logs rent with quick-add and never marks the bill paid, so both count, which breaks "never counted twice". Claude proposes that "Mark paid" lets the user pick an existing spend as well as record a new one. | 2026-12-19 |
| O14 | **Owner action:** real-format coverage | Can the owner provide **format templates** from their own phone, rewritten with fake amounts and names, so the parser knows real layouts? Real notification text must never enter the repo. | 2026-12-25 |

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
- **Lesson:** prefer unstacked PRs. Stacked PRs #5–#7 merged into their base branches and needed recovery PR #8 (already in `CLAUDE.md`).

## 4. Documentation conflicts

All five were resolved by the owner on 2026-12-19. The document changes are in their own PR, branch `docs/resolve-doc-conflicts`. They're kept here as a record.

| # | Conflict | Resolution |
|---|---|---|
| C1 | The MVP said "sign up, sign in", but the owner chose a local app lock now and accounts later (Option A). | MVP = local app lock; sign-in comes with the backend. `PRODUCT_BRIEF.md` §5 updated. |
| C2 | The MVP excluded "payments of any kind", but ADR 0005 (PR #16) adds Scan & Pay. | ADR 0005 kept. The brief now separates payment **initiation** (hand-off to the user's UPI app) from **processing** (never Arth). R7 remains unverified. |
| C3 | The brief's MVP centred on CSV import, while the owner's order of work centres on fast manual capture. | CSV import stays planned but is marked **deferred**. Quick-add and transaction tracking come first. |
| C4 | The architecture "Current state" was stale: ADRs, placeholder tabs, CI steps, `.nvmrc`, tests. | Corrected from the repository state on 2026-12-19. |
| C5 | `README.md` was the React Native template. | Replaced with a short project introduction. |

## 5. Known issues

Found in the 2026-12-19 audit. Nothing has been fixed yet. Details and reasoning are in `FINANCIAL_DOMAIN.md` §5.

| # | Issue | Effect | Severity |
|---|---|---|---|
| F1 | No `transfer` kind. A credit-card bill payment, an ATM withdrawal or a move between your own accounts can only be logged as an expense. | Spending is counted twice | High once accounts are linked or imported; medium now |
| F2 | A recurring bill stops counting as "upcoming" on its due day **whether or not its payment was logged**. | **Latent: no user is affected today.** Users can't create bills yet, and release builds start with no bills. Bills exist only in development seed data. Once bill creation ships, the daily allowance could jump **up** on a due date and overstate safe-to-spend. | High once bill creation ships. It must be fixed before or together with the bills feature. Owner decisions are in §3. |
| F3 | A bill due on day 29–31 is never "due" in shorter months. | It stays "upcoming" all month | Low |
| F4 | "Total available balance" is a starting balance the user typed in, adjusted by logged spends. It isn't a bank balance, but the label doesn't say so. | Users may trust it as their real balance | Medium (trust) |
| F5 | A refund lowers spending in the month it arrives, not the month of the original purchase. A month can show negative net spend. | Month comparisons are skewed | Low. This is a design choice to confirm |

## 6. Next steps (proposed)

1. Notification capture: merge B2. O14 (owner's format templates) is needed before the parser can be trusted on real notifications. The Play listing and privacy-policy text for notification access are still to write, before any store release.
2. F2: the direction is decided (§3). Next is step 1 of the investigation (failing tests that show the bug), then an ADR, then the fix. Not started, and it needs owner approval.
3. Use `/research` to verify the regulatory register's high-priority claims before any work on payments or notification capture.

## 7. Last session handover

**2026-12-19: collaboration operating system.** Four draft PRs, each based on `main` at `76f741e` and none stacked. No app code or financial logic changed.

**Merge order:** #16 → #17 → `docs/resolve-doc-conflicts` → #18 → #19.

| PR | Branch | Contents | Why it's in this position |
|---|---|---|---|
| #16 | `feat/upi-qr-core` | UPI QR parsing and ADR 0005 (opened earlier) | The other PRs refer to ADR 0005 |
| #17 | `docs/project-memory` | This file, `FINANCIAL_DOMAIN.md` (including the F2 decisions), `research/`, `learning/`, the ADR template, `CLAUDE.md` rules | — |
| new | `docs/resolve-doc-conflicts` | C1–C5: `PRODUCT_BRIEF.md`, `TECHNICAL_ARCHITECTURE.md`, `README.md` | Recorded in §4 of this file. The C2 wording refers to ADR 0005. |
| #18 | `chore/claude-skills-agents` | `/explain`, `/adr`, `/dep-review`, `/research`, `/handover`; the `financial-reviewer` and `security-reviewer` agents | The skills read and update files #17 adds |
| #19 | `chore/claude-guard-hook` | Read deny rules for secret files; a fail-closed guard hook (push to `main`, force-push, PR merge) | Last, so the guard switches on after its docs |

**Verified:**
- Each PR on its own: typecheck, lint, format check and tests pass.
- The hook ran inside real headless Claude Code sessions (normal PATH, and a PATH without nvm) and blocked `git push --dry-run origin HEAD:main`.

**Still to verify, after merge, in a session started from `main`:**
1. The guard hook live: `git push --dry-run origin HEAD:main` is blocked, and a feature-branch push still works.
2. The hook's shell script on Linux: CI runs it under `dash` once #19 is pushed. So far it's only tested with macOS `/bin/sh`.
3. The no-Node fallback in a live session. It's tested only by running the script directly.
4. The Read deny rules: a `Read` of a fake `test.keystore` is refused. Use an empty dummy file only.
5. The skills (`/explain`, `/research`, `/handover`, …) and both agents load and run. Claude Code loads them only from the session's own checkout.

**Open:** everything in §2. F2 has its direction decided (§3) and its open questions listed (O5–O9). The investigation hasn't started and needs owner approval.
