# Arth — Financial domain

> How money works in Arth **as implemented**, with the file that implements each rule. If the code and this file disagree, the code is the truth and this file is a bug. Update both in the same PR.
>
> Last checked against the code: 2026-12-27 (income entry and transaction filters; categorisation §3a; choosing the date §2a; transfers §3b)

## 1. Money

- **Amounts are integer paise** (`Paise = number`, `src/core/types.ts`). ₹1 = 100 paise. `assertPaise` rejects non-integers and unsafe integers. `sumPaise` checks the running total too (`src/core/money.ts`).
- **Amounts on transactions are always positive.** The `kind` field gives the direction.
- **Currency** is carried on every record. Only `INR` exists today.
- **Formatting happens only at the UI edge** (`formatInr`). It uses Indian grouping (₹1,24,560) and rounds to the nearest rupee unless `showPaise` is set. Rounding is for display only and never feeds back into maths.
- **Negative amounts** display with a true minus, U+2212 ("−₹532", not a hyphen), from `formatInr` and `formatInrCompact`.
- **Rounding rule for derived amounts:** round in the direction that protects the user. The daily allowance uses `Math.floor`, because overstating safe-to-spend is worse than understating it.
- The database repeats these rules as `CHECK` constraints: integer amounts, greater than 0, valid kinds (`src/data/db/migrations.ts`).

## 2. Time

- Instants are stored as UTC ISO-8601 strings (`occurredAt`).
- Days and months are **calendar days and months in Asia/Kolkata** (`src/core/dates.ts`). IST is UTC+05:30, so a spend at 00:30 IST on 1 April is stored as `2026-03-31T19:00:00Z` but belongs to **April**. Month-boundary tests are in `src/core/__tests__/dates.test.ts`.
- Functions take `now` as an argument instead of reading the clock, so they're testable.

## 2a. Choosing the date of a spend or income

Added 2026-12-27 (T8). People log salary or a forgotten spend days later, so the Add and Edit forms have a date field (`DateField` + `MonthCalendar` in `src/ui`, rules in `src/core/dates.ts`).

- **What can be chosen:** any IST calendar day from the **1st of the month 12 months back** up to **today**. On 27 Dec 2026 that is 1 Dec 2025 – 27 Dec 2026 (`earliestEntryDate`, `BACKDATE_LIMIT_MONTHS`). Whole months keep the calendar simple and are enough to catch up on a forgotten month; the limit stops a mistyped year from hiding an entry. **No future dates.**
- **Default:** today for a new entry; the saved day when editing. One tap for **Today** or **Yesterday**; **Pick a date** opens a month calendar (future days and days before the limit are disabled; each day is read out like "Tuesday, 15 December 2026").
- **The stored time** (`occurredAtForEntryDate`):
  - **Today:** the moment of saving, as before.
  - **A past day:** **12:00 noon IST** that day (`06:30Z`). The real time is unknown; noon is 5½+ hours from either midnight, so it can never slip into a neighbouring day or month, and it reads as a placeholder rather than an invented time.
  - **Editing without changing the day** keeps the saved instant, time and all.
- **Repository check** (`transactionRepository`, `entryOccurredAtProblem`): a new or changed `occurredAt` must be a **full ISO-8601 instant with a zone** (`Z` or `+05:30`; loose text like "2026-12-01" or "Dec 1 2026" is rejected), **no more than 5 minutes ahead** of now (clock-skew allowance, matching capture ingest) and **on or after the earliest day**. It is then **stored normalised to UTC** (`…T06:30:00.000Z`, so stored strings sort in time order) and **capped at now** (`storedEntryOccurredAt`), so the allowance can never move an entry saved at 23:59 IST on 31 Dec into 1 January. An edit that keeps the saved date is not re-checked, so an entry older than the limit can still have its amount or note corrected. `occurredAt` is optional on add and defaults to now.
- **Form left open past midnight:** if the chosen day falls out of the allowed range before Save (e.g. the earliest month rolls over at a month end), the form says "That date is no longer available. Pick another." and saves nothing.
- **Effects:** the date decides which IST day group (Transactions), month (spent this month, budgets, safe-to-spend, summary, analytics) and trend bar an entry counts in. A spend back-dated into **last month** leaves this month's spent and safe-to-spend alone; one back-dated **within this month** counts in this month's spent like any other. **Balances don't depend on the date**: changing only the date moves no money.
- **Bills:** **"Mark paid" with a new spend dates the spend now**, even when it pays last month's bill late: the money moved today, so it counts in this month's spent, while the bill payment row records which month it settled (O6). When a linked spend is **moved to another month**, the link is **kept if the spend's new IST month is the payment month or the month after it** (a bill paid on time, or paid late), and **removed otherwise**, so that month's bill is committed again (F2). Example: December's rent marked paid on 3 January and later re-dated to 31 December stays paid; re-dated to 30 November it is unmarked. The edit form does not yet warn before an unlink.
- **Captured spends** are unaffected: they still take the payment time, capped at the moment of confirming.

## 3. Records

| Kind      | Meaning                       | Required fields    | Effect on spend         |
| --------- | ----------------------------- | ------------------ | ----------------------- |
| `expense` | Money the user spent          | category, merchant | Adds                    |
| `refund`  | Money returned for a purchase | category, merchant | Subtracts (net spend)   |
| `income`  | Money received                | source             | None. Counted as income |

A **transfer** (money moved between two of the user's own accounts) is not a transaction kind. It lives in its own `transfers` table and has no effect on spend or income (§3b).

**Accounts** (`bank`, `cash`, `wallet`, `credit_card`) hold a `balance`. For a card, the balance is the amount owed, stored as a positive number. Expenses, income and transfers move balances, inside the same database transaction as the write (`src/data/repositories/transactionRepository.ts`, `transferRepository.ts`). Users can add, edit and delete expenses and income, and add accounts (2026-12-26). An account's type is fixed once created, because a card's balance means the amount owed. Its balance can be **corrected** directly; a correction isn't a spend and moves no totals. An account can be deleted only if no transaction **and no transfer** uses it (the edit screen says which: "4 spends and 1 transfer"). Names that look like account or card numbers are rejected: 9+ digits in a row once every separator (spaces, dashes, dots, slashes, underscores, commas…) is removed, counting digits from any script such as Devanagari (`looksLikeAccountNumber` in `src/core/sensitiveText.ts`, used by `validateAccountName`). Refunds currently come only from development seed data.

**Income** (2026-12-27) is logged from the same Add screen with a Spend / Income switch:

- **Source** is free text (e.g. "Salary", "Freelance", "Gift"; one-tap suggestions are offered), trimmed, 1–60 characters. The same account-number rule as account names applies, so no account number is stored (`validateIncomeSource`, `src/core/income.ts`).
- **Mis-logging hints:** the form always says that moving your own money between accounts isn't income and points to **Move money** in Accounts (§3b), and that money back for a purchase should be handled on the spend (F5). A source containing words like transfer, self, ATM, top-up or own account gets a soft warning, not a block (`incomeSourceHint`).
- **Amount** follows the same rules as a spend: more than ₹0, at most ₹1 crore, at most 2 decimals (`parseRupeesInput`).
- **It raises the balance** of the bank, cash or wallet account it was received in. **It can't go into a credit card**: a card's balance is an amount owed, and paying a card bill is a transfer (F1), not income. The repository rejects a card; the form only offers other accounts and, when the last-used account isn't valid, picks the first valid one.
- Its date can be chosen when adding or editing, as for spends (§2a). An income can't be turned into a spend (delete it and add the other kind).
- It never counts toward spent, budgets, the daily allowance or insights.

**Recurring bills** have an amount and a due day (1–31).

**Captured spends** (ADR 0006) are parsed from allow-listed payment-app notifications:

- **Storage:** they hold only amount (paise), payee text, posted time (UTC) and source app; never the raw text. They start `pending`.
- **Pending ones count in no total and move no balance** (owner decision O11).
- **Confirming one** creates an ordinary `expense`, with the **payment time** as `occurredAt` (capped at the moment of confirming, since ingest allows posted times up to 5 minutes ahead for clock skew) and the user-chosen category and account, atomically with its balance change (shared `insertExpenseWithBalance`).
- **The parser is strict.** It needs exactly one validly grouped ₹ amount (no `k`/`lakh` multipliers, at most 2 decimals) and a spend word. It drops anything that hints at incoming money, requests, failures, reversals, cancellations, scheduled or AutoPay debits, or **transfers between the user's own accounts or card-bill payments** (see F1).

**Category rules** ("Always use Food & dining for Test Cafe") let Arth learn from the user's choices (`src/core/categoryRules.ts`, `categoryRuleRepository`, migration 5). See §3a.

## 3b. Transfers

Added 2026-12-27 (F1, ADR 0007 — Proposed). Code: `src/core/transfers.ts` (pure rules), `src/data/repositories/transferRepository.ts`, migration 6, `src/features/transfers/`.

- **What it is:** money moved between two of the user's own accounts. Examples: an ATM withdrawal (bank → cash), a wallet top-up (bank → wallet), paying a credit-card bill (bank → card), a cash advance or card-funded wallet top-up (card → wallet).
- **It is never spending or income.** Transfers live in their own `transfers` table, and every spend and income number (monthly totals, budgets, safe-to-spend, insights, analytics, bill linking, capture duplicate checks) reads only `transactions`. `src/data/__tests__/transfersNeverSpend.test.ts` proves those numbers are identical before and after transfers are logged.
- **Balance rules** (`balanceDelta`, `transferEffects`). A transfer of amount A from account F to account T:

  | Account kind              | As **From** | As **To**   |
  | ------------------------- | ----------- | ----------- |
  | bank / cash / wallet      | balance − A | balance + A |
  | credit card (amount owed) | owed + A    | owed − A    |

  So on Home: bank → cash or bank → wallet leaves **Total available balance** unchanged; paying a card bill (bank → card) lowers both available balance and **Card due** by A; card → wallet raises both by A; card → card moves the due between cards.

- **Validation** (`transferProblem`, checked in the form, the repository and partly by `CHECK`s): two different existing accounts; amount a whole number of paise, more than ₹0 and at most ₹1 crore; optional note, trimmed, at most 60 characters, never an account or card number.
- **Soft warnings, never blocks** (`transferWarnings`): moving more than a bank/cash/wallet balance holds, or paying a card more than Arth thinks is owed (the card then shows a credit, a negative amount owed). Balances are estimates (F4), so Arth's figure may be the wrong one.
- **Edit and delete** reverse the old transfer's effect exactly and apply the new one inside one database transaction, so changing the amount or either account never leaves a balance half-moved. A new transfer is dated now; editing keeps its original date. Unlike spends and income (§2a), transfers have no date field yet.
- **Where it shows:** the Transactions list, as a neutral row ("Savings → Cash", "Transfer · note", amount with no + or −). It is never in a day's spent or received total, appears only under the **All** filter (not Spends or Income), and is found by searching either account name or the note. Tapping it opens the editor. Home's "Recent transactions" doesn't list transfers.
- **Entry points:** "Move money" on Accounts (with two or more accounts) and the "Card due ₹X  Pay ›" row under Home's tiles, which opens "Pay card bill" with the card owing the most and its full due prefilled (editable, for part payments), labelled "Arth's estimate of what you owe" (§6). From defaults to a bank account, then any other non-card account. Picking the current To as From swaps the two, so the form stays complete.
- **Card due and card credit:** "Card due" on Home is the sum of what each card **owes** (`max(0, balance)` per card), so a card in credit never hides another card's real due. Credit on overpaid cards is totalled separately ("Card credit", shown on Home only when nothing is owed). `cardToPay` and the "Pay ›" link use the same rule: only cards that owe. A card's balance may be negative (a credit) down to −₹1 crore; Accounts shows it as "in credit", not in the owed style, and renaming the card keeps it. Bank, cash and wallet balances still can't be entered below ₹0.
- **Card bills logged as spends** (soft hints, never blocks): the card's purchases were already counted when made, so paying the bill as a spend counts them twice. The Add spend form warns when the description matches "card bill", "credit card" or "card payment" (`looksLikeCardBillPayment`) and points to Pay card bill. "Mark paid" on a bill with such a name warns the same way and offers "Record as card payment (transfer)". A transfer doesn't mark the bill paid, so the warning suggests deleting that bill.
- **Export and delete:** the CSV export includes transfers as rows of type `transfer`, with the note as description and "From → To" as the account (the CSV-injection guard applies). "Delete all data" deletes transfers before accounts.
- **Captures:** the notification parser still drops likely transfers and card-bill payments (captures only ever become spends). The user logs them with Move money.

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

| Number                              | Definition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Code                                                                         |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Total available balance             | Sum of bank + cash + wallet balances. Home's tile is labelled "Balance" with "Estimated from what you've logged" (F4). Card dues are shown separately and **not** subtracted (owner decision, 2026-11-30). Transfers move it only when a card is involved (§3b).                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `summariseBalances`                                                          |
| Spent this month                    | Expenses − refunds in the current IST month. Can be negative; Home's tile then says "₹X refunded" instead of a negative amount.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `monthlyTotals`                                                              |
| Unpaid bills (committed)            | This month's bills **not marked paid**, whatever their due date (F2). Shown as upcoming, due today or overdue.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `billsThisMonth`, `unpaidBillsFor` (shared by Home and Budgets)              |
| Daily allowance (per day, month view) | `floor((monthly budget − spent this month − upcoming bills) ÷ days remaining)`. Days remaining includes today. At or over budget, it returns `limit_reached` with the amount over. It moves as the user spends today; Home shows **today's pocket** (next row, §4a) instead, which is built on it. | `calculateDailyAllowance` |
| **Today's pocket** (Home headline) | Today's allowance, fixed at the start of the IST day, minus net everyday spending today. See §4a. **With no monthly budget set**, Home shows "Set a monthly budget to see what's safe to spend today" and a button to Budgets instead. | `calculateTodayPocket` (`src/core/todayPocket.ts`), `PocketCard` |
| Monthly budget                      | A standing amount for every month, more than ₹0 and at most ₹1 crore (`settings.monthly_budget_paise`). Validated on read; anything invalid counts as "not set".                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `budgetRepository`, `parseStoredBudget`                                      |
| Budget progress (overall)           | Spent this month **plus** upcoming bills, against the monthly budget. "Left after bills" = budget − spent − upcoming bills, so it equals the allowance's remaining amount. "Near" from 80%.                                                                                                                                                                                                                                                                                                                                                                                                                                               | `budgetProgress`, `buildBudgetsModel`                                        |
| Category limit and progress         | An optional standing limit per category (more than ₹0, at most ₹1 crore). Progress = that category's net spend this month (a net refund counts as ₹0 used and is shown as "refunded") **plus** that category's bills not yet marked paid, so a Rent row with the rent unpaid shows nothing left. Limits that add up to more than the monthly budget give a warning, not a block.                                                                                                                                                                                                                                                          | `categoryBudgetRows`                                                         |
| Insights (Home, summary)            | Rule-based, at most 3, about the current IST month (`generateInsights`): (1) the biggest category change against **the same days** of last month, when both sides are at least ₹500 and the change is at least 25%; the percent is display-only and a drop never shows as "100% less"; (2) small spends under ₹100, when there are 5 or more (expenses only); (3) the place spent at most often, 3 or more visits, ignoring category-name placeholders. Labelled "Based on what you've logged".                                                                                                                                           | `src/core/insights.ts`                                                       |
| Monthly summary                     | Income, spent (net of refunds) and "left over" = income − spent, as logged. The current month is compared with the same days of last month; past months with the whole previous month. **Income and left-over rows appear only once income is logged for that month**: many people log only their spends, and "income − spent" with no income would read as overspending. Until then the card suggests logging income. "Hide amounts" carries over from Home.                                                                                                                                                                             | `monthSummary`, `MonthlySummaryScreen`                                       |
| Analytics: month range              | Any IST month from the month of the earliest record up to the current month; never a future month (`monthAnalytics` throws). Home's "Monthly summary", "Spending by category → Details" and "Monthly spending → Details" all open it.                                                                                                                                                                                                                                                                                                                                                                                                     | `monthAnalytics`, `earliestMonth`, `MonthlySummaryScreen`                    |
| Analytics: spent                    | Expenses − refunds in the IST month (same number as the summary, taken from `monthSummary`). For the **current month it covers the 1st to today**, in the totals, categories, daily strip and trend alike; anything dated later in the month is not counted. (Confirmed captures are dated no later than the moment of confirming, so a phone clock running ahead can't create one.) Income never counts as spending. Can be negative ("₹X refunded").                                                                                                                                                                                    | `monthAnalytics`                                                             |
| Analytics: by category              | Each category's expenses − refunds. **A category whose refunds outweigh its spends is listed last as "refunded" with an empty bar, never a negative bar.** A category that nets to exactly ₹0 is left out. Share = the category's net ÷ the sum of all categories above ₹0, so the shares of spending categories add up to 100% (whole percents, display only, with "<1%" for a tiny non-zero share; rounding can make them sum to 99–101%). Bar length is relative to the biggest category. Change is against the previous month's same window (below).                                                                                  | `monthAnalytics`                                                             |
| Analytics: partial-month comparison | Current month: the 1st to today against the 1st to the same day of the previous month, clamped to that month's length (on 31 March, all 28 days of February). Past month: the whole month against the whole previous month, whatever their lengths (April's 30 days vs all 31 of March). Matches `monthSummary` and insights. Wording: "the same days last month", "all of Feb" when the clamp covers the whole previous month, or "last month". When the previous window has no expense or refund it says "No spending logged"; a net refund there reads "₹X refunded", never "nothing" or a "more/less" comparison (also per category). | `monthAnalytics`                                                             |
| Analytics: day by day               | Net spend per IST day, every day of the month (28–31; 29 in a leap February). Days after today in the current month are empty slots. The highest day is the largest net above ₹0 (the earliest on a tie); none when no day is above ₹0. "Spent on N of M days" counts days above ₹0 up to today. The daily average = spent ÷ days so far, rounded to whole paise for display only.                                                                                                                                                                                                                                                        | `monthAnalytics`, `MonthlySummaryScreen`                                     |
| Analytics: six-month trend          | The six IST months ending with the chosen month: spent (net of refunds) and income, if any. Past months are whole calendar months (`monthlyTotals`); **the current month uses the same 1st-to-today window as "Analytics: spent"**, so "so far" is one number everywhere on the screen. Bars are relative to the biggest month; a net-refund month shows no bar and reads "₹X refunded".                                                                                                                                                                                                                                                  | `monthAnalytics`                                                             |
| Transactions list                   | Grouped by IST day; each day header shows net spend (expenses − refunds) and, when that day had income, "+₹" received (under Spends only the spend; under Income only what was received; a payday with no spend shows only "+₹"). A chosen category that no longer has any spends falls back to all categories. Filters: kind (All / Spends / Income), category (spends and refunds only) and IST month (current month plus earlier months with data). They combine with search, which matches the merchant or the income source. Transfers are listed under All only, never in day totals (§3b).                                         | `filterTransactions`, `filterableMonths`, `groupByDay`, `searchTransactions` |

## 4a. Today's pocket (Home)

Home leads with one question: _how much can I still spend today?_ (2026-12-27, Pocket design).

```
spentToday = today's expenses (not bill payments) − today's refunds, never below ₹0
allowance  = floor((monthly budget − spent before today − unpaid bills) ÷ days remaining incl. today)
left       = allowance − spentToday
```

- **"Today"** is the IST calendar day of now (`dayKeyOf`): from 00:00 IST, i.e. 18:30 UTC the evening before. A spend at 23:59 IST belongs to that day; at 00:00 the pocket **refills**: yesterday's spending moves into "spent before today" and a new allowance is worked out over the days left.
- **Spent before today** = spent this month (net of refunds, §4) − spentToday. So the allowance is the existing daily allowance computed as if today's everyday spending hadn't happened yet. It is **fixed against today's everyday spending**: spending today only moves `left`. Changes to bills, the budget or earlier days (marking a bill paid, adding a bill, editing or back-dating an older spend) recompute it. (The old Home number shrank with every spend, so "safe to spend today" kept changing under the user.)
- **Bills.** A spend linked to a bill payment ("Mark paid", any month) is **not** today's spending: it counts as before today, just as the unpaid bill it replaces was already set aside. Marking rent paid today therefore leaves the allowance and `left` unchanged, instead of putting the user ₹18,000 over today's limit.
- **Over today's limit** (`left < 0`): the arc is empty and Home says "₹Z over today's limit" (Z = −left), in words and colour. Tomorrow's allowance is lower, because the overspend is then "before today".
- **Refunds today** (conservative, owner decision 2026-12-27) are netted only against today's expenses, up to their amount, so spentToday is never below ₹0. Any refund beyond that counts as **before today**: it raises the allowance, spread over the days left, as the per-day allowance always did. Home therefore never shows more left than today's allowance (never "₹11,500 of ₹1,500"). Example: ₹500 spent and ₹2,000 refunded today, budget ₹30,000, 20 days left: spent today ₹0, allowance (30,000 + 1,500) ÷ 20 = ₹1,575.
- **Income** and **transfers** never affect it.
- **Monthly budget used up**: only when nothing is left **now** (`budget − spent this month − unpaid bills ≤ 0`, the same "left after bills" Budgets shows). There's no pocket; Home says "Monthly budget used up" and "Over by ₹X", X = max(0, spent this month + unpaid bills − budget) (exactly at budget reads "Nothing left to spend", never −₹0). A refund today that brings the month back under budget reopens the pocket. Example: budget ₹40,000, ₹40,500 spent on 5 Dec, ₹2,000 refunded today: ₹1,500 is left, so the pocket opens at ₹1,500 ÷ 20 = ₹75, matching Budgets. (If nothing was left at the start of the day but something is now, the pocket opens with a ₹0 allowance and `left` = min(−spentToday, left now); with spentToday ≥ ₹0 this can't currently happen.)
- **₹0 allowance** (less than a paisa a day left): the arc is empty, and any spend today is "over".
- **Last day of the month**: days remaining is 1, so the allowance is everything left.
- **Rounding (never overstate)**: the allowance is floored to the paisa (§1). On screen, "left" and "of ₹X" are rounded **down** to whole rupees (`leftForDisplay`: ₹644.60 shows as ₹644) and "over today's limit" **up** (`overForDisplay`: one paisa over reads "₹1 over", never "₹0 over"). Spent today uses `formatInr`'s usual rounding.
- **Hidden amounts**: the arc still shows the proportion left (it isn't an amount); every amount, including the screen-reader labels, is masked.

Example (12 Dec, 20 days left; budget ₹40,000; ₹10,000 spent on 10 Dec; ₹2,000 of bills not marked paid; ₹300 spent today): allowance = floor((40,000 − 10,000 − 2,000) ÷ 20) = **₹1,400**; spent today ₹300; **left ₹1,100** (arc 79% full). Spend ₹1,500 more today and Home shows "₹400 over today's limit"; at midnight the 13 Dec allowance becomes (40,000 − 11,800 − 2,000) ÷ 19 = ₹1,378.94.

## 5. Known gaps

These are tracked in `STATUS.md` §5. Each fix needs tests for the edge case named.

- **F1. No transfers. Fixed 2026-12-27 (§3b, ADR 0007, migration 6).** Moving money between the user's own accounts (paying a card bill, an ATM withdrawal, topping up a wallet) used to be loggable only as an expense (and, since income entry, income), which counted spending twice and inflated income. Transfers now have their own table and screen ("Move money"), move only the two balances, and never count as spend or income. The income form now points to Move money instead of balance corrections. The notification parser still drops likely transfers rather than capturing them (they're logged by hand). Transfers logged as expenses or income **before** this fix stay as they are: the user can delete them and re-log them as transfers.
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
- **F4. Balances are estimates.** A balance is a typed-in starting value plus logged spends. It drifts from the bank whenever a spend isn't logged. Home's Balance tile says "Estimated from what you've logged", on screen and to screen readers (see §6).
- **F5. Refund timing.** A refund counts in the month it arrives, not the month of the purchase. This is common in budgeting apps, but it should be an explicit choice. It's now visible on Budgets: a big refund can make "left after bills" more than the budget itself. Home and Budgets agree, because they use the same basis. _Since income can be logged (2026-12-27)_, a refund may be logged as income instead; the original spend then still counts in spent and budgets while income is inflated. Refunds have no editor yet, so the income form tells users to edit or delete that spend instead.
- **Duplicate detection (captured spends):**
  - Only an exact repeat (same app, amount and posted time) is dropped.
  - The same amount within 2 minutes is **flagged** as a possible duplicate, and so is a hand-logged spend with the same amount within 15 minutes.
  - Nothing is merged automatically.
  - A spend logged by hand much later than the payment won't be flagged, so the review screen must say that.
  - A **back-dated** hand-logged spend is stamped noon IST (§2a), so it may be hours away from the captured payment's real time and won't be flagged as a duplicate of it either.
- **Not yet relevant:** reconciliation, multi-currency, and splitting one payment across categories.

## 6. Data provenance (rule going forward)

Users must always be able to tell what kind of number they're looking at. Every number shown belongs to one of these classes, and the UI wording must not suggest a stronger class than the truth:

| Class            | Example                                                         | Wording guidance                                                                  |
| ---------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| **Recorded**     | A spend the user typed or confirmed                             | Plain                                                                             |
| **Imported**     | A row from a statement file or a captured notification (future) | Show the source and allow correction                                              |
| **Calculated**   | Daily allowance, monthly totals                                 | Exact given the inputs. Say what they're based on ("based on what you've logged") |
| **Estimated**    | Account balances, category guessed from a merchant code         | Say "estimated" or "about"; never call it a bank balance                          |
| **AI-generated** | Future insights or summaries                                    | Label as AI, give the basis, never present as fact or advice                      |

Arth never shows a bank-verified balance today, because no bank data source exists.

## 7. Domain terms (plain language)

- **Paise:** 1/100 of a rupee. Storing paise as whole numbers avoids floating-point errors (in JavaScript, `0.1 + 0.2 = 0.30000000000000004`).
- **UPI:** India's real-time payment system, run by **NPCI**. People pay to a **VPA** (UPI ID, e.g. `testmerchant@bank`) from a UPI app.
- **UPI intent / deep link:** a `upi://pay?...` link that opens the user's UPI app with the payee pre-filled. The user approves with their UPI PIN _inside that app_. Arth never sees the PIN and never moves money.
- **MCC:** merchant category code, a 4-digit code describing a merchant's business. Arth uses it to guess a category.
- **BharatQR / EMVCo QR:** an interoperable merchant QR format with a checksum (CRC-16).
- **Account Aggregator (AA):** an RBI framework for sharing bank data with user consent. Arth doesn't use it. See ADR 0005 (PR #16) and the regulatory register.
