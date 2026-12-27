import { monthKeyOf } from './dates';
import type { ListEntry } from './transactionsByDay';
import {
  CATEGORY_IDS,
  type CategoryId,
  type MonthKey,
  type Transaction,
} from './types';

/**
 * What the Transactions list shows. A discriminated union, so a category can
 * only be chosen alongside "Spends" — income has no category.
 */
export type KindFilter =
  | { kind: 'all' }
  | { kind: 'income' }
  /** Expenses and refunds; `categoryId` null means every category. */
  | { kind: 'spends'; categoryId: CategoryId | null };

export interface TransactionFilter {
  kind: KindFilter;
  /** An IST month, or null for all time. */
  month: MonthKey | null;
}

export const NO_FILTER: TransactionFilter = {
  kind: { kind: 'all' },
  month: null,
};

export function isFiltered(filter: TransactionFilter): boolean {
  return filter.kind.kind !== 'all' || filter.month !== null;
}

function isSpend(
  tx: ListEntry,
): tx is Extract<Transaction, { kind: 'expense' | 'refund' }> {
  return tx.kind === 'expense' || tx.kind === 'refund';
}

/** Transfers show only under "All": they are neither spends nor income (F1). */
function matchesKind(tx: ListEntry, kind: KindFilter): boolean {
  switch (kind.kind) {
    case 'all':
      return true;
    case 'income':
      return tx.kind === 'income';
    case 'spends':
      return (
        isSpend(tx) &&
        (kind.categoryId === null || tx.categoryId === kind.categoryId)
      );
  }
}

/** Keeps the entries matching every part of the filter, in their order. */
export function filterTransactions<T extends ListEntry>(
  transactions: readonly T[],
  filter: TransactionFilter,
): T[] {
  return transactions.filter(
    tx =>
      matchesKind(tx, filter.kind) &&
      (filter.month === null || monthKeyOf(tx.occurredAt) === filter.month),
  );
}

/**
 * Months to offer as filters: the current IST month (always, so the choice
 * exists before anything is logged) plus every earlier month with at least
 * one transaction, newest first. Future-dated transactions don't add months.
 */
export function filterableMonths(
  transactions: readonly Pick<ListEntry, 'occurredAt'>[],
  nowIso: string,
): MonthKey[] {
  const current = monthKeyOf(nowIso);
  const months = new Set<MonthKey>([current]);
  for (const tx of transactions) {
    const month = monthKeyOf(tx.occurredAt);
    // `YYYY-MM` keys sort as text in calendar order.
    if (month < current) {
      months.add(month);
    }
  }
  return [...months].sort().reverse();
}

/** Categories that appear on at least one spend or refund, in the app's usual order. */
export function spendCategoriesIn(
  transactions: readonly ListEntry[],
): CategoryId[] {
  const used = new Set<CategoryId>();
  for (const tx of transactions) {
    if (isSpend(tx)) {
      used.add(tx.categoryId);
    }
  }
  return CATEGORY_IDS.filter(id => used.has(id));
}
