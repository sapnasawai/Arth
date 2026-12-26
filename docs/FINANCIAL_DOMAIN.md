# Arth — Financial domain

> How money works in Arth **as implemented**, with the file that implements each rule. If the code and this file disagree, the code is the truth and this file is a bug. Update both in the same PR.
>
> Last checked against the code: 2026-12-19 (`main` at #15)

## 1. Money

- **Amounts are integer paise** (`Paise = number`, `src/core/types.ts`). ₹1 = 100 paise. `assertPaise` rejects non-integers and unsafe integers. `sumPaise` checks the running total too (`src/core/money.ts`).
- **Amounts on transactions are always positive.** The `kind` field gives the direction.
- **Currency** is carried on every record. Only `INR` exists today.
- **Formatting happens only at the UI edge** (`formatInr`). It uses Indian grouping (₹1,24,560) and rounds to the nearest rupee unless `showPaise` is set. Rounding is for display only and never feeds back into maths.
- **Rounding rule for derived amounts:** round in the direction that protects the user. The daily allowance uses `Math.floor`, because overstating safe-to-spend is worse than understating it.
- The database repeats these rules as `CHECK` constraints: integer amounts, greater than 0, valid kinds (`src/data/db/migrations.ts`).

## 2. Time

- Instants are stored as UTC ISO-8601 strings (`occurredAt`).
- Days and months are **calendar days and months in Asia/Kolkata** (`src/core/dates.ts`). IST is UTC+05:30, so a spend at 00:30 IST on 1 April is stored as `2026-03-31T19:00:00Z` but belongs to **April**. Month-boundary tests are in `src/core/__tests__/dates.test.ts`.
- Functions take `now` as an argument instead of reading the clock, so they're testable.

## 3. Records

| Kind | Meaning | Required fields | Effect on spend |
|---|---|---|---|
| `expense` | Money the user spent | category, merchant | Adds |
| `refund` | Money returned for a purchase | category, merchant | Subtracts (net spend) |
| `income` | Money received | source | None. Counted as income |

**Accounts** (`bank`, `cash`, `wallet`, `credit_card`) hold a `balance`. For a card, the balance is the amount owed, stored as a positive number. Today only expenses move balances, and they move inside the same database transaction as the write (`src/data/repositories/transactionRepository.ts`). Users can add, edit and delete expenses only. Refunds and income currently come only from development seed data.

**Recurring bills** have an amount and a due day (1–31).

**Captured spends** (ADR 0006) are parsed from allow-listed payment-app notifications:
- **Storage:** they hold only amount (paise), payee text, posted time (UTC) and source app; never the raw text. They start `pending`.
- **Pending ones count in no total and move no balance** (owner decision O11).
- **Confirming one** creates an ordinary `expense`, with the **payment time** as `occurredAt` and the user-chosen category and account, atomically with its balance change (shared `insertExpenseWithBalance`).
- **The parser is strict.** It needs exactly one validly grouped ₹ amount (no `k`/`lakh` multipliers, at most 2 decimals) and a spend word. It drops anything that hints at incoming money, requests, failures, reversals, cancellations, scheduled or AutoPay debits, or **transfers between the user's own accounts or card-bill payments** (see F1).

## 4. Derived numbers

| Number | Definition | Code |
|---|---|---|
| Total available balance | Sum of bank + cash + wallet balances. Card dues are shown separately and **not** subtracted (owner decision, 2026-11-30). | `summariseBalances` |
| Spent this month | Expenses − refunds in the current IST month. Can be negative. | `monthlyTotals` |
| Upcoming bills | Recurring bills whose due day is **after** today | `upcomingBillsFor` (shared by Home and Budgets) |
| **Daily allowance** (headline) | `floor((monthly budget − spent this month − upcoming bills) ÷ days remaining)`. Days remaining includes today. At or over budget, it returns `limit_reached` with the amount over. **With no monthly budget set**, Home shows "Set a monthly budget" instead of any allowance. | `calculateDailyAllowance`, `DailyAllowanceCard` |
| Monthly budget | A standing amount for every month, more than ₹0 and at most ₹1 crore (`settings.monthly_budget_paise`). Validated on read; anything invalid counts as "not set". | `budgetRepository`, `parseStoredBudget` |
| Budget progress (overall) | Spent this month **plus** upcoming bills, against the monthly budget. "Left after bills" = budget − spent − upcoming bills, so it equals the allowance's remaining amount. "Near" from 80%. | `budgetProgress`, `buildBudgetsModel` |
| Category limit and progress | An optional standing limit per category (more than ₹0, at most ₹1 crore). Progress = that category's net spend this month (a net refund counts as ₹0 used and is shown as "refunded") **plus** upcoming bills in that category, so a Rent row with the rent still due shows nothing left. Limits that add up to more than the monthly budget give a warning, not a block. | `categoryBudgetRows` |

## 5. Known gaps

These are tracked in `STATUS.md` §5. Each fix needs tests for the edge case named.

- **F1. No transfers.** Moving money between the user's own accounts (paying a card bill, an ATM withdrawal, topping up a wallet) is neither spending nor income. Recording it as an expense counts the spend twice: once at the shop on the card, then again when the bill is paid. A `transfer` kind (from account → to account, excluded from spend) is needed before any import or auto-capture, because those sources are full of transfers. *Mitigation since 2026-12-25 (notification capture, ADR 0006):* the parser **drops** likely transfers and card-bill payments instead of capturing them as spends. They're missed (the user can add them by hand), not double-counted, until a `transfer` kind exists.
- **F2. Bills drop out on their due day whether or not they were paid.** `bill.dueDay > today` assumes that by the due day the payment has been logged as a transaction. If it wasn't, the bill vanishes from "upcoming" and the daily allowance **rises** that day, overstating safe-to-spend. If the user pays early and logs it, the bill is counted twice until the due day. That understates safe-to-spend, which is the safe direction. **Latent:** users can't create bills yet, and release builds start with no bills. **Decided direction (owner, 2026-12-19):**
  - "Paid" means the user confirmed it. Automatic matching may later suggest a payment, but never decides.
  - Unpaid bills stay committed until the end of the month and show as overdue after their due date.
  - Expected and actual amounts are stored separately, and any difference is shown.
  - Monthly bills only.
  - A payment counts once, toward both the overall and the category budget.
  - Still open: month-end carry-over, late and partial payments, amount changes, and linking a spend that's already logged (`STATUS.md` O5–O9).
- **F3. Due days 29–31.** In shorter months, `dueDay > today` stays true all month (for example, day 31 in a 30-day month). Clamp to the month's last day.
- **F4. Balances are estimates.** A balance is a typed-in starting value plus logged spends. It drifts from the bank whenever a spend isn't logged. The UI calls it "Total available balance" without saying it's an estimate (see §6).
- **F5. Refund timing.** A refund counts in the month it arrives, not the month of the purchase. This is common in budgeting apps, but it should be an explicit choice. It's now visible on Budgets: a big refund can make "left after bills" more than the budget itself. Home and Budgets agree, because they use the same basis.
- **Duplicate detection (captured spends):**
  - Only an exact repeat (same app, amount and posted time) is dropped.
  - The same amount within 2 minutes is **flagged** as a possible duplicate, and so is a hand-logged spend with the same amount within 15 minutes.
  - Nothing is merged automatically.
  - A spend logged by hand much later than the payment won't be flagged, so the review screen must say that.
- **Not yet relevant:** reconciliation, multi-currency, and splitting one payment across categories.

## 6. Data provenance (rule going forward)

Users must always be able to tell what kind of number they're looking at. Every number shown belongs to one of these classes, and the UI wording must not suggest a stronger class than the truth:

| Class | Example | Wording guidance |
|---|---|---|
| **Recorded** | A spend the user typed or confirmed | Plain |
| **Imported** | A row from a statement file or a captured notification (future) | Show the source and allow correction |
| **Calculated** | Daily allowance, monthly totals | Exact given the inputs. Say what they're based on ("based on what you've logged") |
| **Estimated** | Account balances, category guessed from a merchant code | Say "estimated" or "about"; never call it a bank balance |
| **AI-generated** | Future insights or summaries | Label as AI, give the basis, never present as fact or advice |

Arth never shows a bank-verified balance today, because no bank data source exists.

## 7. Domain terms (plain language)

- **Paise:** 1/100 of a rupee. Storing paise as whole numbers avoids floating-point errors (in JavaScript, `0.1 + 0.2 = 0.30000000000000004`).
- **UPI:** India's real-time payment system, run by **NPCI**. People pay to a **VPA** (UPI ID, e.g. `testmerchant@bank`) from a UPI app.
- **UPI intent / deep link:** a `upi://pay?...` link that opens the user's UPI app with the payee pre-filled. The user approves with their UPI PIN *inside that app*. Arth never sees the PIN and never moves money.
- **MCC:** merchant category code, a 4-digit code describing a merchant's business. Arth uses it to guess a category.
- **BharatQR / EMVCo QR:** an interoperable merchant QR format with a checksum (CRC-16).
- **Account Aggregator (AA):** an RBI framework for sharing bank data with user consent. Arth doesn't use it. See ADR 0005 (PR #16) and the regulatory register.
