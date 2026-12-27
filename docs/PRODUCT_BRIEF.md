# Arth — Product Brief

> Status: **Draft for approval** · Owner: Sapna Sawai · Last updated: 2026-12-19

## 1. Vision

Arth (अर्थ — "wealth, meaning, purpose") helps people in India understand and control their money with as little effort as possible. It turns raw transactions into a clear answer to the question people actually ask every day: **"How much can I safely spend today?"**

## 2. Problem

- Money is spread across UPI apps, bank accounts, credit cards and cash. Nobody has one picture.
- Bank statements are hard to read; UPI narrations (`UPI/DR/4123.../SWIGGY/...`) are cryptic.
- Budgeting apps ask for too much manual work, so people stop using them after a few weeks.
- Most people do not know their real "safe to spend" number until the month is already over.

## 3. Target users (initial)

| Persona | Description | Main need |
|---|---|---|
| **Young salaried professional** (primary) | 22–35, metro/tier-1 city, salary credited monthly, heavy UPI user, 1–2 bank accounts, maybe 1 credit card | Stop running out of money before payday; know daily safe spend |
| **Freelancer / irregular income** (secondary) | Variable monthly income | Smooth spending across lean months |
| **Household money manager** (later) | Manages family expenses | Shared budgets — *not in MVP* |

## 4. Core features

| Feature | Description | MVP? |
|---|---|---|
| Accounts | User creates accounts (bank, card, cash, wallet) manually | ✅ |
| Transactions | Manual entry + list/search/filter | ✅ |
| Import | CSV/XLSX statement import with column mapping, duplicate detection | ⏸ Deferred: still planned (CSV first), after quick-add and transaction tracking |
| Categorisation | Rule-based auto-categorisation (merchant/UPI-handle rules), user corrections become rules | ✅ |
| Scan & Pay | Scan a UPI QR in Arth, hand the payment to the user's own UPI app, and record the spend. **Payment initiation only** (see §6). | Planned: ADR 0005, proposed in PR #16 |
| Budgets | Monthly budget overall and per category | ✅ |
| **Daily spending limit** | `(monthly budget − spent so far − committed upcoming bills) ÷ days remaining`, recalculated daily | ✅ (headline feature) |
| Recurring bills | Rent, EMIs, subscriptions — reduce the safe-to-spend number before they hit | ✅ (manual) |
| Insights | "You spent 40% more on food delivery than last month" — rule-based | ✅ (basic) |
| AI insights | Natural-language questions and summaries using an LLM, with explicit consent | ❌ Phase 9 |
| PDF statement import | Many Indian banks send password-protected PDFs | ❌ Later |
| SMS parsing (Android) | Read bank SMS to auto-capture transactions | ❌ Needs Google Play policy review |
| Bank connection | RBI **Account Aggregator** framework | ❌ Only after regulatory/partnership work |
| Shared/family budgets | | ❌ Later |
| Investments, net worth, tax | | ❌ Out of scope |

## 5. MVP scope (definition)

The MVP is a mobile app (Android + iOS) where a user can:

1. Lock the app with biometrics or a PIN (a local app lock). User accounts (sign-up and sign-in) come with the backend, not in the MVP (owner decision 2026-12-12).
2. Create accounts and add transactions manually.
3. *(Deferred, still planned)* Import a CSV bank statement (synthetic during development). Fast quick-add and transaction tracking come first (owner decision 2026-12-19).
4. See transactions auto-categorised, and correct them.
5. Set a monthly budget and recurring bills.
6. See a daily safe-to-spend number on the home screen.
7. See a simple monthly summary with 2–3 rule-based insights.
8. Export and permanently delete all their data.

**Explicitly not in MVP:** bank connections, SMS reading, processing or holding payments, investment advice, credit products, AI chat.

**Order of work** (owner decision 2026-12-12): quick-add → transactions list → settings (budget, theme, privacy, export, delete) → app lock → small-spend insights.

### 5.1 First run (onboarding)

Release builds start empty (synthetic seed data exists only in `__DEV__` builds), so a new user is walked through a short setup before Home:

1. **Welcome**: what Arth does, and the privacy promise (encrypted and readable only on this phone, no sign-up or server, never bank passwords, card numbers or OTPs).
2. **First account** (required): the same form and validation as Settings → Accounts (a nickname, not a number; type; starting balance). Every spend is paid from an account, so this step can't be skipped.
3. **Monthly budget** (optional, "Skip for now"): the same form as Budgets. Without one, Home asks for a budget instead of showing safe-to-spend.
4. **Automatic capture** (Android only, optional): a short intro linking to the existing capture disclosure screen (ADR 0006).

**When it shows:** when there are **no accounts and** the `onboarding_done` row in the `settings` table isn't set. Accounts are the main signal because a count can't drift from reality the way a flag alone can; the flag only stops someone who deletes their only (unused) account from being sent back through the welcome screens. "Delete all data" empties both, so onboarding returns. If storage can't be read, the main app opens (its screens have their own retry). The decision is made at start-up and on request (finish, delete-all), not on every change, so adding the first account doesn't end onboarding before the budget step.

**Zero-data states:** Add spend/income with no account explains why and offers "Add an account"; Home says "No accounts yet", "Set a monthly budget" and "Log your first spend with + Add" instead of ₹0 figures that look real.

Code: `src/features/onboarding/` (decision in `firstRun.ts`, state in `OnboardingProvider.tsx`), `src/data/repositories/onboardingRepository.ts`, gated in `src/navigation/RootNavigator.tsx` with React Navigation's conditionally defined screens.

## 6. Non-goals

- Arth never processes, holds or moves money. (Moving money or giving credit would bring RBI licensing requirements.)
- **Payment initiation is not payment processing.**
  - Arth may *initiate* a UPI payment: it hands a `upi://pay` link to an external UPI app the user chooses. The user checks and approves it there with their UPI PIN, and that app and the banks process it.
  - Arth never sees the PIN, never holds funds, and is not part of clearing or settlement.
  - Apart from this hand-off, Arth is informational.
  - Whether initiating payments this way creates any NPCI or RBI obligation is **not yet verified** (regulatory register R7).
- Arth does not give regulated investment advice (SEBI).
- Arth does not sell user data or show ads based on financial data.

## 7. Data policy for development

- **Only synthetic or mock data** in development, test, CI and staging.
- No real bank credentials, statements or production data on developer machines or in AI tools.
- A synthetic data generator (Indian merchants, UPI narrations, salaries in INR) will be built in Phase 2.

## 8. Success metrics (once live)

| Metric | Why |
|---|---|
| D30 retention | Budgeting apps die from abandonment |
| % of transactions auto-categorised correctly | Measures how much manual work we remove |
| Weekly users who open the daily limit screen | Validates the headline feature |
| Crash-free sessions ≥ 99.5% | Trust |
| Zero security incidents involving user data | Non-negotiable |

## 9. Open questions

- Pricing: free during beta; decide freemium vs subscription later.
- Language: English first; Hindi + regional languages later (design for i18n from day one).
- Name/trademark check for "Arth" in app stores before public launch.
