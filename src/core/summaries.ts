import { monthKeyOf } from './dates';
import { sumPaise } from './money';
import type {
  Account,
  CategoryId,
  MonthKey,
  Paise,
  Transaction,
} from './types';

export interface BalanceSummary {
  /** Bank + cash + wallet. */
  available: Paise;
  /**
   * Credit-card outstanding, shown separately rather than subtracted. Only
   * cards that owe count: a card in credit (negative amount owed, e.g. after
   * overpaying) must not hide what another card really owes.
   */
  creditCardDue: Paise;
  /** Total credit on cards that were overpaid (positive). */
  creditCardCredit: Paise;
}

export function summariseBalances(
  accounts: readonly Account[],
): BalanceSummary {
  const isCard = (a: Account) => a.kind === 'credit_card';
  return {
    available: sumPaise(accounts.filter(a => !isCard(a)).map(a => a.balance)),
    creditCardDue: sumPaise(
      accounts.filter(isCard).map(a => Math.max(0, a.balance)),
    ),
    creditCardCredit: sumPaise(
      accounts.filter(isCard).map(a => Math.max(0, -a.balance)),
    ),
  };
}

export interface MonthlyTotals {
  income: Paise;
  /** Net of refunds. */
  expenses: Paise;
}

export function monthlyTotals(
  transactions: readonly Transaction[],
  month: MonthKey,
): MonthlyTotals {
  let income = 0;
  let expenses = 0;
  for (const tx of transactions) {
    if (monthKeyOf(tx.occurredAt) !== month) {
      continue;
    }
    if (tx.kind === 'income') {
      income = sumPaise([income, tx.amount]);
    } else if (tx.kind === 'expense') {
      expenses = sumPaise([expenses, tx.amount]);
    } else {
      expenses = sumPaise([expenses, -tx.amount]);
    }
  }
  return { income, expenses };
}

export interface CategorySpend {
  categoryId: CategoryId;
  amount: Paise;
}

/** Net spend per category for a month, largest first. Categories at ≤ ₹0 are left out. */
export function categoryBreakdown(
  transactions: readonly Transaction[],
  month: MonthKey,
): CategorySpend[] {
  const totals = new Map<CategoryId, Paise>();
  for (const tx of transactions) {
    if (tx.kind === 'income' || monthKeyOf(tx.occurredAt) !== month) {
      continue;
    }
    const signed = tx.kind === 'expense' ? tx.amount : -tx.amount;
    totals.set(
      tx.categoryId,
      sumPaise([totals.get(tx.categoryId) ?? 0, signed]),
    );
  }
  return [...totals]
    .filter(([, amount]) => amount > 0)
    .map(([categoryId, amount]) => ({ categoryId, amount }))
    .sort(
      (a, b) => b.amount - a.amount || a.categoryId.localeCompare(b.categoryId),
    );
}

export interface MonthSpend {
  month: MonthKey;
  expenses: Paise;
}

export function spendByMonth(
  transactions: readonly Transaction[],
  months: readonly MonthKey[],
): MonthSpend[] {
  return months.map(month => ({
    month,
    expenses: monthlyTotals(transactions, month).expenses,
  }));
}

/** Most recent first. Compares parsed instants, not strings, so mixed ISO offsets sort correctly. */
export function recentTransactions(
  transactions: readonly Transaction[],
  limit: number,
): Transaction[] {
  return [...transactions]
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
    .slice(0, limit);
}
