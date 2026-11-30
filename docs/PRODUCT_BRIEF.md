# Arth — Product Brief

> Status: **Draft for approval** · Owner: Sapna Sawai · Last updated: 2026-11-30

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
| Import | CSV/XLSX statement import with column mapping, duplicate detection | ✅ (CSV first) |
| Categorisation | Rule-based auto-categorisation (merchant/UPI-handle rules), user corrections become rules | ✅ |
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

1. Sign up, sign in, and lock the app with biometrics.
2. Create accounts and add transactions manually.
3. Import a CSV bank statement (synthetic during development).
4. See transactions auto-categorised, and correct them.
5. Set a monthly budget and recurring bills.
6. See a daily safe-to-spend number on the home screen.
7. See a simple monthly summary with 2–3 rule-based insights.
8. Export and permanently delete all their data.

**Explicitly not in MVP:** bank connections, SMS reading, payments of any kind, investment advice, credit products, AI chat.

## 6. Non-goals

- Arth never moves money. It is read-only and informational. (Moving money or giving credit would bring RBI licensing requirements.)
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
