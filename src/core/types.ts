/**
 * Domain types shared by every feature. Pure data — no React, no I/O — so this
 * folder can move to `packages/core` unchanged.
 */

/**
 * Money in integer paise (₹1 = 100 paise). Never a float: 0.1 + 0.2 !== 0.3,
 * and those errors compound across thousands of transactions.
 */
export type Paise = number;

/** Only INR for now; carried on records so multi-currency is a data change, not a rewrite. */
export type CurrencyCode = 'INR';

/** `YYYY-MM` for a calendar month in Asia/Kolkata. */
export type MonthKey = string;

// Runtime lists so data read from storage can be validated against the types.
export const ACCOUNT_KINDS = ['bank', 'cash', 'wallet', 'credit_card'] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  currency: CurrencyCode;
  /**
   * For bank/cash/wallet: money available. For credit_card: the outstanding
   * amount owed, as a positive number.
   */
  balance: Paise;
}

export const CATEGORY_IDS = [
  'food',
  'groceries',
  'transport',
  'shopping',
  'bills',
  'rent',
  'entertainment',
  'health',
  'other',
] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

interface TransactionBase {
  id: string;
  accountId: string;
  currency: CurrencyCode;
  /** Always positive; `kind` says which direction the money moved. */
  amount: Paise;
  /** UTC ISO-8601 instant. Converted to IST only when grouping or displaying. */
  occurredAt: string;
}

/**
 * A discriminated union: checking `kind` tells TypeScript which fields exist,
 * so an income can never accidentally be given a spending category.
 */
export type Transaction =
  | (TransactionBase & {
      kind: 'expense';
      categoryId: CategoryId;
      merchant: string;
    })
  | (TransactionBase & {
      kind: 'refund';
      categoryId: CategoryId;
      merchant: string;
    })
  | (TransactionBase & { kind: 'income'; source: string });
