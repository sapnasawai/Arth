import { daysInMonth, monthKeyOf, recentMonthKeys, toIstDate } from './dates';
import { sumPaise } from './money';
import { categoryBreakdown } from './summaries';
import type { CategoryId, MonthKey, Paise, Transaction } from './types';

/** A spend below this counts as "small" — the everyday ₹10–₹100 Arth is about. */
export const SMALL_SPEND_PAISE: Paise = 100_00;
/** Ignore category changes when either side is below this: too noisy. */
const MIN_COMPARABLE_PAISE: Paise = 500_00;
/** Only mention a change of at least this much. */
const MIN_CHANGE_FRACTION = 0.25;

export type Insight =
  | {
      kind: 'category_change';
      categoryId: CategoryId;
      thisMonth: Paise;
      /** Last month over the same days (1st to today), for a fair comparison. */
      lastMonthSameDays: Paise;
      /** Whole percent, for display only; never fed back into maths. */
      changePercent: number;
    }
  | { kind: 'small_spends'; count: number; total: Paise }
  | {
      kind: 'frequent_merchant';
      merchant: string;
      count: number;
      total: Paise;
    };

function expensesIn(
  transactions: readonly Transaction[],
  month: MonthKey,
  throughDay: number,
): Transaction[] {
  return transactions.filter(
    tx =>
      tx.kind !== 'income' &&
      monthKeyOf(tx.occurredAt) === month &&
      toIstDate(tx.occurredAt).day <= throughDay,
  );
}

/**
 * Up to three rule-based insights about this IST month, most useful first.
 * Pure and deterministic. Insights describe what the user logged, nothing more
 * (FINANCIAL_DOMAIN §6: calculated, not bank-verified).
 *
 * @param ignoreMerchants merchant names that aren't really merchants, e.g. a
 *   category name used when a spend was saved without a note.
 */
export function generateInsights(
  transactions: readonly Transaction[],
  now: string,
  { ignoreMerchants = [] }: { ignoreMerchants?: readonly string[] } = {},
): Insight[] {
  const [lastMonth, thisMonth] = recentMonthKeys(now, 2);
  const today = toIstDate(now).day;
  const [ly, lm] = lastMonth.split('-').map(Number);
  const insights: Insight[] = [];

  // 1. The biggest category change against the same days last month. On the
  // 29th–31st a shorter previous month is compared whole, a small bias toward
  // "more" that the 25% threshold mostly absorbs. Refunds net in (F5 applies).
  const current = categoryBreakdown(
    expensesIn(transactions, thisMonth, today),
    thisMonth,
  );
  const previous = new Map(
    categoryBreakdown(
      expensesIn(transactions, lastMonth, Math.min(today, daysInMonth(ly, lm))),
      lastMonth,
    ).map(c => [c.categoryId, c.amount]),
  );
  let best: Extract<Insight, { kind: 'category_change' }> | null = null;
  let bestFraction = 0;
  for (const { categoryId, amount } of current) {
    const before = previous.get(categoryId) ?? 0;
    if (amount < MIN_COMPARABLE_PAISE || before < MIN_COMPARABLE_PAISE) {
      continue;
    }
    const fraction = (amount - before) / before;
    if (
      Math.abs(fraction) < MIN_CHANGE_FRACTION ||
      Math.abs(fraction) <= Math.abs(bestFraction)
    ) {
      continue;
    }
    bestFraction = fraction;
    best = {
      kind: 'category_change',
      categoryId,
      thisMonth: amount,
      lastMonthSameDays: before,
      // Never "100% less" while something was still spent.
      changePercent: Math.max(-99, Math.round(fraction * 100)),
    };
  }
  if (best) {
    insights.push(best);
  }

  const spends = transactions.filter(
    tx => tx.kind === 'expense' && monthKeyOf(tx.occurredAt) === thisMonth,
  );

  // 2. Small spends adding up. Expenses only: this is about how often small
  // amounts go out, so a later refund doesn't undo the habit.
  const small = spends.filter(tx => tx.amount < SMALL_SPEND_PAISE);
  if (small.length >= 5) {
    insights.push({
      kind: 'small_spends',
      count: small.length,
      total: sumPaise(small.map(tx => tx.amount)),
    });
  }

  // 3. The place spent at most often (by visits, then amount).
  const ignored = new Set(ignoreMerchants.map(m => m.trim().toLowerCase()));
  const byMerchant = new Map<
    string,
    { merchant: string; count: number; total: Paise }
  >();
  for (const tx of spends) {
    if (tx.kind !== 'expense') {
      continue;
    }
    const key = tx.merchant.trim().toLowerCase();
    if (key === '' || ignored.has(key)) {
      continue;
    }
    const entry = byMerchant.get(key) ?? {
      merchant: tx.merchant.trim(),
      count: 0,
      total: 0,
    };
    entry.count += 1;
    entry.total = sumPaise([entry.total, tx.amount]);
    byMerchant.set(key, entry);
  }
  const top = [...byMerchant.values()].sort(
    (a, b) =>
      b.count - a.count ||
      b.total - a.total ||
      a.merchant.localeCompare(b.merchant),
  )[0];
  if (top && top.count >= 3) {
    insights.push({ kind: 'frequent_merchant', ...top });
  }

  return insights.slice(0, 3);
}

export interface CategoryComparison {
  categoryId: CategoryId;
  amount: Paise;
  previous: Paise;
}

export interface MonthSummary {
  month: MonthKey;
  income: Paise;
  /** Net of refunds. */
  spent: Paise;
  /** income − spent, as logged; negative when more went out than came in. */
  leftOver: Paise;
  /** The previous month's spend over the compared days. */
  previousSpent: Paise;
  /** True when only the 1st to `throughDay` of each month is compared. */
  partial: boolean;
  categories: CategoryComparison[];
}

function previousMonthOf(month: MonthKey): MonthKey {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/**
 * One month's totals and categories against the previous month. Pass
 * `throughDay` for the current month so it is compared with the same days of
 * last month (1st to that day), not a whole month it hasn't had yet.
 */
export function monthSummary(
  transactions: readonly Transaction[],
  month: MonthKey,
  { throughDay }: { throughDay?: number } = {},
): MonthSummary {
  const previousMonth = previousMonthOf(month);
  const [py, pm] = previousMonth.split('-').map(Number);
  const previousDay =
    throughDay === undefined ? 31 : Math.min(throughDay, daysInMonth(py, pm));
  const inWindow = (key: MonthKey, lastDay: number) =>
    transactions.filter(
      tx =>
        monthKeyOf(tx.occurredAt) === key &&
        toIstDate(tx.occurredAt).day <= lastDay,
    );
  const totals = (txs: readonly Transaction[]) => {
    let income = 0;
    let spent = 0;
    for (const tx of txs) {
      if (tx.kind === 'income') {
        income = sumPaise([income, tx.amount]);
      } else {
        spent = sumPaise([
          spent,
          tx.kind === 'expense' ? tx.amount : -tx.amount,
        ]);
      }
    }
    return { income, spent };
  };
  const thisWindow = inWindow(month, throughDay ?? 31);
  const previousWindow = inWindow(previousMonth, previousDay);
  const now = totals(thisWindow);
  const previous = new Map(
    categoryBreakdown(previousWindow, previousMonth).map(c => [
      c.categoryId,
      c.amount,
    ]),
  );
  return {
    month,
    income: now.income,
    spent: now.spent,
    leftOver: sumPaise([now.income, -now.spent]),
    previousSpent: totals(previousWindow).spent,
    partial: throughDay !== undefined,
    categories: categoryBreakdown(thisWindow, month).map(c => ({
      ...c,
      previous: previous.get(c.categoryId) ?? 0,
    })),
  };
}
