# Arth — Status and handover

> The one place for **what is true right now**: what's built, what's in flight, what's undecided, what's known to be wrong. Read it at the start of every session; update it at the end (the `/handover` skill does this). Stable rules live in `CLAUDE.md`; decisions in `docs/adr/`.
>
> Last updated: 2026-12-19

## 1. Where the product is

- **Built and merged (PRs #1–#15):** project foundation and CI; navigation shell (ADR 0001); design system (`src/ui`); domain core (`src/core`: paise, IST dates, daily allowance, summaries); dashboard; encrypted on-device storage (ADR 0004); quick-add expense; Transactions screen grouped by day with search; edit and delete spends.
- **Open:** PR #16 `feat/upi-qr-core`: UPI QR parsing and payment links, plus ADR 0005 (*Proposed*). CI was green on 2026-12-19, and it's waiting for owner review.
- **Platforms:** every UI PR so far was verified on the Android emulator and the iOS simulator.
- **No** backend, cloud resources, real users or real data.

## 2. Waiting on the owner

| # | Decision | Context | Since |
|---|---|---|---|
| O1 | Camera/QR library for Scan & Pay | `react-native-camera-kit` (1 package, both platforms) vs `react-native-vision-camera` (4 packages on Android). Claude leans to camera-kit. A full `/dep-review` is still needed. | 2026-12-19 |
| O2 | Accept ADR 0005 (automatic capture) | Direction agreed in principle. Its regulatory claims are unverified (see `research/REGULATORY_REGISTER.md`). | 2026-12-19 |
| O3 | Resolve the documentation conflicts below | Claude must not pick a side silently. | 2026-12-19 |
| O4 | Approve the planning docs | `PRODUCT_BRIEF`, `TECHNICAL_ARCHITECTURE`, `ENGINEERING_WORKFLOW`, `SECURITY_BASELINE`, `AI_ENGINEERING` and `LEARNING_ROADMAP` all still say "Draft for approval". | 2026-11-30 |

## 3. Owner decisions not yet reflected in the docs they affect

Until now these lived only in Claude's machine-local memory. They're recorded here so they survive a lost laptop or a new tool.

- **2026-12-12, core aim:** make people aware of every spend, even ₹10–20, and become one place for all their money. Order of work: quick-add → transactions list → settings (budget, theme, privacy, export, delete) → app lock → small-spend insights.
- **2026-12-12, auth "Option A":** a local app lock (biometric/PIN) now. Real sign-in arrives with the backend, built behind an interface so Cognito can slot in later.
- **2026-12-12, capture without restrictions:** automatic capture must not trigger App Store or Play restrictions, so there's no `READ_SMS`. The owner is interested in "Pay via Arth" (UPI hand-off). This became ADR 0005.
- **2026-12-12, app ID:** `in.arthapp.app` (already in `CLAUDE.md`).
- **2026-12-12, tooling:** `agent-device` (pinned version, run via `npx`) is approved as a dev tool for driving simulators. It is not a project dependency.
- **Lesson:** prefer unstacked PRs. Stacked PRs #5–#7 merged into their base branches and needed recovery PR #8 (already in `CLAUDE.md`).

## 4. Documentation conflicts (need an owner decision)

| # | Conflict | Where |
|---|---|---|
| C1 | The MVP says "sign up, sign in", but the owner chose a local app lock now and accounts later (Option A). | `PRODUCT_BRIEF.md` §5 vs §3 above |
| C2 | The MVP excludes "payments of any kind", but ADR 0005 adds Scan & Pay: Arth hands a `upi://pay` link to the user's UPI app and never moves money itself. Both statements can be true, but the brief needs to say which. | `PRODUCT_BRIEF.md` §5–6 vs ADR 0005 (PR #16) |
| C3 | The brief's MVP centres on CSV import and rule-based categorisation, while the owner's order of work centres on fast manual capture and auto-capture. Import isn't started. | `PRODUCT_BRIEF.md` §4–5 vs §3 above |
| C4 | The architecture "Current state" table is dated 2026-12-12. It lists ADRs 0001–0003 as accepted (0004 is since accepted) and says CI runs "type-check, lint, test" (a format check has since been added). | `TECHNICAL_ARCHITECTURE.md` §1 |
| C5 | `README.md` is still the React Native template. The public repo has no project description. | `README.md` |

## 5. Known issues

Found in the 2026-12-19 audit. Nothing has been fixed yet. Details and reasoning are in `FINANCIAL_DOMAIN.md` §5.

| # | Issue | Effect | Severity |
|---|---|---|---|
| F1 | No `transfer` kind. A credit-card bill payment, an ATM withdrawal or a move between your own accounts can only be logged as an expense. | Spending is counted twice | High once accounts are linked or imported; medium now |
| F2 | A recurring bill stops counting as "upcoming" on its due day **whether or not its payment was logged**. | The daily allowance can jump **up** on the due date, which overstates safe-to-spend | High: this is the headline number |
| F3 | A bill due on day 29–31 is never "due" in shorter months. | It stays "upcoming" all month | Low |
| F4 | "Total available balance" is a starting balance the user typed in, adjusted by logged spends. It isn't a bank balance, but the label doesn't say so. | Users may trust it as their real balance | Medium (trust) |
| F5 | A refund lowers spending in the month it arrives, not the month of the original purchase. A month can show negative net spend. | Month comparisons are skewed | Low. This is a design choice to confirm |

## 6. Next steps (proposed)

1. Owner: review and merge #16, then decide O1 so Scan & Pay can continue.
2. Decide how to fix F2. It's a small, testable change in `buildDashboardModel` and should come before more features build on the daily allowance.
3. Use `/research` to verify the regulatory register's high-priority claims before any work on payments or notification capture.
4. Resolve C1–C5 and refresh the stale docs.

## 7. Last session handover

**2026-12-19: collaboration operating system** (three draft PRs, each based on `main` at `76f741e`)
- Audited the repo, docs, Claude configuration and Claude's local memory.
- **PR 1** `docs/project-memory`: this file, `FINANCIAL_DOMAIN.md`, `research/` (registers, all unverified), `learning/`, the ADR template's Risks and References sections, and `CLAUDE.md`'s fact, teaching and memory rules.
- **PR 2** `chore/claude-skills-agents`: `/explain`, `/adr`, `/dep-review`, `/research`, `/handover` and the read-only `financial-reviewer` and `security-reviewer` agents.
- **PR 3** `chore/claude-guard-hook`: Read deny rules for secret files and a tested guard hook against pushing to `main`, force-pushing and merging PRs.
- No app code or financial logic changed. Known issues F1–F5 are recorded, not fixed.
- Open: everything in §2 and §4. The F2 investigation plan was given to the owner in the session and hasn't started.
