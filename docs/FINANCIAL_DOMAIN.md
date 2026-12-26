# Arth — Financial domain

> How money works in Arth **as implemented**, with the file that implements each rule. If the code and this file disagree, the code is the truth and this file is a bug. Update both in the same PR.
>
> Last checked against the code: 2026-12-27 (income entry and transaction filters; categorisation §3a)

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

**Accounts** (`bank`, `cash`, `wallet`, `credit_card`) hold a `balance`. For a card, the balance is the amount owed, stored as a positive number. Expenses and income move balances, inside the same database transaction as the write (`src/data/repositories/transactionRepository.ts`). Users can add, edit and delete expenses and income, and add accounts (2026-12-26). An account's type is fixed once created, because a card's balance means the amount owed. Its balance can be **corrected** directly; a correction isn't a spend and moves no totals. An account can be deleted only if no transaction uses it. Names that look like account or card numbers are rejected: 9+ digits in a row once every separator (spaces, dashes, dots, slashes, underscores, commas…) is removed, counting digits from any script such as Devanagari (`looksLikeAccountNumber` in `src/core/sensitiveText.ts`, used by `validateAccountName`). Refunds currently come only from development seed data.

**Income** (2026-12-27) is logged from the same Add screen with a Spend / Income switch:
- **Source** is free text (e.g. "Salary", "Freelance", "Gift"; one-tap suggestions are offered), trimmed, 1–60 characters. The same account-number rule as account names applies, so no account number is stored (`validateIncomeSource`, `src/core/income.ts`).
- **Mis-logging hints:** the form always says that moving your own money between accounts isn't income (F1) and that money back for a purchase should be handled on the spend (F5). A source containing words like transfer, self, ATM, top-up or own account gets a soft warning, not a block (`incomeSourceHint`).
- **Amount** follows the same rules as a spend: more than ₹0, at most ₹1 crore, at most 2 decimals (`parseRupeesInput`).
- **It raises the balance** of the bank, cash or wallet account it was received in. **It can't go into a credit card**: a card's balance is an amount owed, and paying a card bill is a transfer (F1), not income. The repository rejects a card; the form only offers other accounts and, when the last-used account isn't valid, picks the first valid one.
- Editing keeps the original date, as for spends. An income can't be turned into a spend (delete it and add the other kind).
- It never counts toward spent, budgets, the daily allowance or insights.

**Recurring bills** have an amount and a due day (1–31).

**Captured spends** (ADR 0006) are parsed from allow-listed payment-app notifications:
- **Storage:** they hold only amount (paise), payee text, posted time (UTC) and source app; never the raw text. They start `pending`.
- **Pending ones count in no total and move no balance** (owner decision O11).
- **Confirming one** creates an ordinary `expense`, with the **payment time** as `occurredAt` and the user-chosen category and account, atomically with its balance change (shared `insertExpenseWithBalance`).
- **The parser is strict.** It needs exactly one validly grouped ₹ amount (no `k`/`lakh` multipliers, at most 2 decimals) and a spend word. It drops anything that hints at incoming money, requests, failures, reversals, cancellations, scheduled or AutoPay debits, or **transfers between the user's own accounts or card-bill payments** (see F1).

**Category rules** ("Always use Food & dining for Test Cafe") let Arth learn from the user's choices (`src/core/categoryRules.ts`, `categoryRuleRepository`, migration 5). See §3a.

## 3a. Categorisation

How a spend gets its category, in order:

Category rules apply to **spends only** (expenses and captured payments). Income has no category, so the income form shows no rule caption, "Always use" toggle or rules link.

1. **The user's pick always wins.** Tapping a category is final for that spend.
2. **A category rule** for the merchant, if one exists:
   - **Add spend:** when the note ("What was it for?") matches a rule and the user hasn't tapped a category, the rule's category is preselected with "Picked by your rule for …". Changing the note so it no longer matches goes back to the default. Editing a spend never changes its category from a rule.
   - **Review payments (captures):** a rule for the payee is preselected instead of the default. The starting pick is fixed when the card appears, so it never changes under the user's finger; the caption "Matches your rule for this payee" follows the current rules.
3. **The default:** the category of the last spend logged (`getQuickAddDefaults`). The capture parser makes **no** category guess today; there's no merchant-code (MCC) lookup yet.

**Matching is exact and predictable.** Both sides go through `normaliseMerchant`: Unicode NFKC, lower-case, apostrophes removed, other punctuation and symbols turned into spaces, whitespace collapsed, trailing company forms dropped, repeatedly (Pvt Ltd, Pvt Limited, Private Ltd, Private Limited, Ltd, Limited, LLP, Inc; never down to nothing), cut to 100 characters, then stripped again in case the cut ended on one. The result is idempotent: normalising a key again never changes it, which stored rules rely on (a stored key that isn't is skipped on read, and `upsertRule` refuses to write one). Devanagari and other scripts keep their letters and vowel signs. There is no partial or fuzzy matching: "Test Cafe Pune" doesn't match a rule for "Test Cafe".

**Rules are only made by an explicit tap.** When saving a spend (add, edit, or confirming a capture) with a real merchant, Arth offers "Always use <category> for <merchant>" if no rule says that already: to create one (no rule yet) or to change one (the user picked something else). The toggle **always starts off**, even after a correction. Overriding a rule for one spend is common (medicine bought at the supermarket), and a toggle that starts on would change future spends unless the user notices it: a silent change in practice. Changing the merchant or category after turning it on turns it off again (and changing back doesn't turn it back on), so a rule is only saved for the exact statement the user saw. The rule and the spend are two separate writes, rule first: a failed rule saves nothing, but if the spend then fails, the rule the user asked for stays. No rule is offered for spends without a note or captures without a payee, so placeholder names like "Groceries" never become rules.

**Rules never rewrite saved spends.** A rule, a changed rule or a deleted rule affects only spends saved afterwards. Past spends keep the category they were saved with, so past months and budgets never shift without the user editing a spend.

**Storage:** `category_rules` (merchant key, display name, category, created/updated time). It's inside the encrypted database, cleared by "Delete all data", and excluded from backups like everything else. Rules are listed and deleted on "Category rules" (from Edit spend; a Settings link is planned). Merchant names are user data and are never logged.

## 4. Derived numbers

| Number | Definition | Code |
|---|---|---|
| Total available balance | Sum of bank + cash + wallet balances. Card dues are shown separately and **not** subtracted (owner decision, 2026-11-30). | `summariseBalances` |
| Spent this month | Expenses − refunds in the current IST month. Can be negative. | `monthlyTotals` |
| Unpaid bills (committed) | This month's bills **not marked paid**, whatever their due date (F2). Shown as upcoming, due today or overdue. | `billsThisMonth`, `unpaidBillsFor` (shared by Home and Budgets) |
| **Daily allowance** (headline) | `floor((monthly budget − spent this month − upcoming bills) ÷ days remaining)`. Days remaining includes today. At or over budget, it returns `limit_reached` with the amount over. **With no monthly budget set**, Home shows "Set a monthly budget" instead of any allowance. | `calculateDailyAllowance`, `DailyAllowanceCard` |
| Monthly budget | A standing amount for every month, more than ₹0 and at most ₹1 crore (`settings.monthly_budget_paise`). Validated on read; anything invalid counts as "not set". | `budgetRepository`, `parseStoredBudget` |
| Budget progress (overall) | Spent this month **plus** upcoming bills, against the monthly budget. "Left after bills" = budget − spent − upcoming bills, so it equals the allowance's remaining amount. "Near" from 80%. | `budgetProgress`, `buildBudgetsModel` |
| Category limit and progress | An optional standing limit per category (more than ₹0, at most ₹1 crore). Progress = that category's net spend this month (a net refund counts as ₹0 used and is shown as "refunded") **plus** that category's bills not yet marked paid, so a Rent row with the rent unpaid shows nothing left. Limits that add up to more than the monthly budget give a warning, not a block. | `categoryBudgetRows` |
| Insights (Home, summary) | Rule-based, at most 3, about the current IST month (`generateInsights`): (1) the biggest category change against **the same days** of last month, when both sides are at least ₹500 and the change is at least 25%; the percent is display-only and a drop never shows as "100% less"; (2) small spends under ₹100, when there are 5 or more (expenses only); (3) the place spent at most often, 3 or more visits, ignoring category-name placeholders. Labelled "Based on what you've logged". | `src/core/insights.ts` |
| Monthly summary | Income, spent (net of refunds) and "left over" = income − spent, as logged. The current month is compared with the same days of last month; past months with the whole previous month. **Income and left-over rows appear only once income is logged for that month**: many people log only their spends, and "income − spent" with no income would read as overspending. Until then the card suggests logging income. "Hide amounts" carries over from Home. | `monthSummary`, `MonthlySummaryScreen` |
| Transactions list | Grouped by IST day; each day header shows net spend (expenses − refunds) and, when that day had income, "+₹" received (under Spends only the spend; under Income only what was received; a payday with no spend shows only "+₹"). A chosen category that no longer has any spends falls back to all categories. Filters: kind (All / Spends / Income), category (spends and refunds only) and IST month (current month plus earlier months with data). They combine with search, which matches the merchant or the income source. | `filterTransactions`, `filterableMonths`, `groupByDay`, `searchTransactions` |

## 5. Known gaps

These are tracked in `STATUS.md` §5. Each fix needs tests for the edge case named.

- **F1. No transfers.** Moving money between the user's own accounts (paying a card bill, an ATM withdrawal, topping up a wallet) is neither spending nor income. Recording it as an expense counts the spend twice: once at the shop on the card, then again when the bill is paid. A `transfer` kind (from account → to account, excluded from spend) is needed before any import or auto-capture, because those sources are full of transfers. *Mitigation since 2026-12-25 (notification capture, ADR 0006):* the parser **drops** likely transfers and card-bill payments instead of capturing them as spends. They're missed (the user can add them by hand), not double-counted, until a `transfer` kind exists. Hand-logged transfers still inflate "spent", lower "left over", and can show up in insights (for example, three wallet top-ups as the most frequent place). Since income can be logged (2026-12-27), the receiving side of a transfer logged as income also inflates income and "left over" (for example an ATM withdrawal logged as an expense from the bank plus income into cash). The income form warns against this and points to correcting balances in Accounts instead.
- **F2. Bills dropped out on their due day whether or not they were paid. Fixed 2026-12-26 (`src/core/bills.ts`, migration 4).**
  - **Paid now means the user marked it paid.** "Mark paid" either records a new spend or links one already logged (O9). The link is a `bill_payments` row: one per bill per month, one spend per bill.
  - **An unpaid bill stays committed** (set aside from safe-to-spend and the budget) **for the whole month**, and shows as overdue after its due day.
  - **A paid bill stops being committed.** Its spend counts once, in spent, toward both the overall and the category budget.
  - **Removing the payment makes the bill unpaid again.** Deleting the linked spend does this automatically (`ON DELETE CASCADE`). Moving the spend to another month unlinks it too.
  - **"Mark unpaid" keeps the spend**, so the money counts twice (spent and committed) until the user deletes it. That's the safe direction, and the confirmation says so.
  - **"Mark paid" applies to this month or last month only.** When last month's bill was never marked, the screen asks which month the payment is for. A late payment for November then marks November and leaves December committed (O6). The month shown on screen is sent with the action, so a tap just after IST midnight can't mark the wrong month.
  - **Link candidates come from every category** (the bill's own first). A payment logged under another category can still be linked instead of being recorded twice.
  - **Wording:** "Not marked paid · was due on the 5th", not "overdue", because autopay may already have paid it. Amounts are "held back from safe-to-spend", not "set aside", because Arth moves no money.
  - **Decisions on the former open questions** (Claude's recommendations, applied 2026-12-26; the owner may override):
    - **O5:** an unpaid bill ends with its month. There's no carry-over; each month starts unpaid.
    - **O6:** a late payment counts in the month the money moved. "Mark paid" always marks the **current** month.
    - **O7:** a partial payment marks the bill paid, and the difference from the expected amount is shown.
    - **O8:** a paid month keeps the expected amount it was marked against (`expected_paise`). The actual amount is read live from the linked spend, so editing the spend updates it.
    - **O9:** "Mark paid" offers this month's unlinked spends in the bill's category.
- **F3. Due days 29–31. Fixed 2026-12-26:** the due day is clamped to the month's last day (`effectiveDueDay`), e.g. 31 → 30 in November and → 28 or 29 in February.
- **F4. Balances are estimates.** A balance is a typed-in starting value plus logged spends. It drifts from the bank whenever a spend isn't logged. The UI calls it "Total available balance" without saying it's an estimate (see §6).
- **F5. Refund timing.** A refund counts in the month it arrives, not the month of the purchase. This is common in budgeting apps, but it should be an explicit choice. It's now visible on Budgets: a big refund can make "left after bills" more than the budget itself. Home and Budgets agree, because they use the same basis. *Since income can be logged (2026-12-27)*, a refund may be logged as income instead; the original spend then still counts in spent and budgets while income is inflated. Refunds have no editor yet, so the income form tells users to edit or delete that spend instead.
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
