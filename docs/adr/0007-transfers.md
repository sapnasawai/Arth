# 0007. Transfers between own accounts

- **Status:** Proposed (needs the owner's approval: it adds migration 6 and changes money logic)
- **Date:** 2026-12-27
- **Deciders:** Sapna Sawai (owner), with Claude as implementer

## Context

Arth had no way to record money moving between the user's own accounts: an ATM withdrawal (bank → cash), a wallet top-up (bank → wallet) or paying a credit-card bill (bank → card). The only options were an expense, an income, or both, which counts spending twice (once at the shop on the card, again when the bill is paid), inflates income, lowers safe-to-spend and pollutes insights (`FINANCIAL_DOMAIN.md` F1). This must be fixed before any import or automatic capture, because those sources are full of transfers.

A transfer touches two accounts and is neither spending nor income. A credit card's stored balance is the amount owed, so the direction of a balance change depends on the account kind.

## Decision

1. **A separate `transfers` table** (migration 6): `id`, `from_account_id`, `to_account_id` (both FKs to `accounts`, `CHECK` they differ), `amount_paise` (integer, > 0), `currency` (`INR`, as on every record), optional `note` (1–60 characters), `occurred_at` (UTC) and `created_at`. Indexes on the date and on each account.
2. **Balance rules as pure functions** in `src/core/transfers.ts`. Bank/cash/wallet: out −A, in +A. Credit card (amount owed): out +A (cash advance, card-funded top-up), in −A (paying the bill). The repository applies them in SQL.
3. **Atomic writes with exact reversal.** Add, edit and delete each change the record and both balances inside one database transaction. Edit reverses the old transfer (with the accounts' kinds read from the database) and applies the new one, so it may change the amount and either account.
4. **Accounts used by a transfer can't be deleted**, like accounts used by a transaction.
5. **Display:** transfers appear in the Transactions list as neutral rows, under "All" only, never in day totals. They're included in the CSV export (type `transfer`) and cleared by "Delete all data".
6. **Soft warnings, not blocks**, for moving more than a balance or paying a card more than its due: balances are typed-in estimates (F4).

## Alternatives considered

- **A `transfer` kind in `transactions`.** Rejected. SQLite can't alter the table's `CHECK` constraints (kind list, category/source rule) without rebuilding the table, which is risky for an encrypted on-device database with no server copy. Worse, every spend and income total reads `transactions` and branches on `kind`; each would have to learn to skip transfers, and one missed branch silently counts money twice. A separate table makes "never spend or income" true by construction.
- **Two linked transactions (an expense out and an income in), flagged as a transfer.** Rejected for the same reasons, plus the two halves can drift apart on edit or delete, and income can't go into a card.
- **Balance corrections only** (the previous advice). Rejected: it leaves no record, so the user can't see or undo what moved, and a later edit of a starting balance silently absorbs it.
- **Block moving more than the source balance, or overpaying a card.** Rejected: Arth's balances are estimates. Blocking would stop the user recording something that really happened whenever Arth's figure is wrong. A warning keeps them informed.
- **Put the ₹1 crore limit in a `CHECK`.** Not done, matching `transactions`: changing the limit later would need a table rebuild. TypeScript enforces it on every write.

## Consequences

- Spend, income, budget, safe-to-spend, insights, analytics, bill linking and capture duplicate checks need no change and can't count transfers; a test proves each is identical before and after transfers.
- List helpers (`groupByDay`, `searchTransactions`, `filterTransactions`, `spendCategoriesIn`) now accept `Transaction | TransferListItem`, so anything new that lists entries must decide how to treat transfers (the type system forces the choice).
- Paying more than a card's due leaves a negative amount owed (a credit). Card balances may therefore be negative (down to −₹1 crore) in the account editor, so renaming keeps the credit. "Card due" counts only cards that owe, and credit is totalled separately. A cash account driven below zero by spends still has to be corrected to ₹0 or more before it can be renamed (unchanged).
- A credit-card bill set up as a recurring bill and marked paid with a new spend would still count the card's purchases twice. The spend form and "Mark paid" warn and point to Pay card bill; they don't block.
- Transfers already logged as expenses or income before this change stay as they are; the user can delete and re-log them.
- The notification parser still drops likely transfers (captures only become spends). Capturing them as transfers is a later step.

## Risks

- **A balance off after an edit.** Mitigated by exact reversal in one transaction, real-SQL tests for every edit shape, rollback tests, and a randomised add/edit/delete sequence that must return every balance to its start.
- **A future screen sums `transactions` plus `transfers` by mistake.** Mitigated by the separate type and the "never spend" test, which would fail.
- **Card credit hiding a due.** Avoided: "Card due" sums only positive amounts owed, and a mixed-sign test covers it.

## References

- `docs/FINANCIAL_DOMAIN.md` §3b (rules as implemented), §5 F1.
- `src/core/transfers.ts`, `src/data/repositories/transferRepository.ts`, `src/data/db/migrations.ts` (migration 6).
- ADR 0004 (encrypted local storage: why a table rebuild is costly), ADR 0006 (notification capture drops transfers).
