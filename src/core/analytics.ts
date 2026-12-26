import { daysInMonth, monthKeyOf, toIstDate } from './dates';
import { monthSummary } from './insights';
import { sumPaise } from './money';
import { monthlyTotals } from './summaries';
import type { CategoryId, MonthKey, Paise, Transaction } from './types';

/**
 * "Where did my money go" for one IST month. Pure and deterministic: every
 * amount is integer paise. The category `share`/`fraction` fields are
 * display-only (bar lengths and whole percents) and never feed back into
 * money maths.
 */

export interface AnalyticsCategory {
  categoryId: CategoryId;
  /** Expenses − refunds in the compared window. Negative means net refunded. */
  net: Paise;
  /** The same category over the previous month's compared window. */
  previous: Paise;
  /** Part of all net spending (categories above ₹0 only); 0 when refunded. */
  share: number;
  /** Bar length against the biggest category, 0–1; 0 when refunded. */
  fraction: number;
}

export interface AnalyticsDay {
  /** Day of the IST month, 1–31. */
  day: number;
  /** Net spend that day; can be negative when a refund outweighs spends. */
  net: Paise;
  /** A day of the current month that hasn't happened yet. */
  future: boolean;
}

export interface AnalyticsTrendMonth {
  month: MonthKey;
  /** Net of refunds; for the current month, so far. */
  spent: Paise;
  income: Paise;
}

export interface MonthAnalytics {
  month: MonthKey;
  /** True for the current IST month, which is still in progress. */
  isCurrent: boolean;
  /** Last day of the month included: today for the current month. */
  throughDay: number;
  /** Net of refunds; can be negative. */
  spent: Paise;
  income: Paise;
  /** income − spent, as logged; negative when more went out than came in. */
  leftOver: Paise;
  /** The previous month over the compared days (1st to `throughDay`). */
  previousSpent: Paise;
  /** True when only the same days of the previous month are compared. */
  partial: boolean;
  /** The month compared against. */
  previousMonth: MonthKey;
  /**
   * True when the whole previous month is compared: always for a past month,
   * and for the current one once today is past the previous month's last day
   * (31 March compares all of February).
   */
  previousWhole: boolean;
  /** Whether the compared window has any expense or refund at all. */
  previousHasRecords: boolean;
  /** Net-positive categories largest first, then net-refunded ones. */
  categories: AnalyticsCategory[];
  /** Every day of the month, 1 to its last day. */
  daily: AnalyticsDay[];
  /** The day with the largest net spend; null when no day is above ₹0. */
  highestDay: { day: number; net: Paise } | null;
  /** Six months ending with this one, oldest first. */
  trend: AnalyticsTrendMonth[];
}

export const TREND_MONTHS = 6;

function parseMonth(month: MonthKey): { year: number; month: number } {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!match) {
    throw new RangeError(`Invalid month key: ${month}`);
  }
  return { year: Number(match[1]), month: Number(match[2]) };
}

/** Moves a month key by whole months: ("2026-01", -1) → "2025-12". */
export function shiftMonth(month: MonthKey, by: number): MonthKey {
  const { year, month: m } = parseMonth(month);
  const index = year * 12 + (m - 1) + by;
  const y = Math.floor(index / 12);
  return `${y}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** Earliest IST month with any record, or null when there are none. */
export function earliestMonth(
  transactions: readonly Transaction[],
): MonthKey | null {
  let earliest: MonthKey | null = null;
  for (const tx of transactions) {
    const key = monthKeyOf(tx.occurredAt);
    // `YYYY-MM` keys sort correctly as strings.
    if (earliest === null || key < earliest) {
      earliest = key;
    }
  }
  return earliest;
}

function signedSpend(tx: Transaction): Paise {
  return tx.kind === 'expense'
    ? tx.amount
    : tx.kind === 'refund'
    ? -tx.amount
    : 0;
}

function netByCategory(
  transactions: readonly Transaction[],
  month: MonthKey,
  throughDay: number,
): Map<CategoryId, Paise> {
  const totals = new Map<CategoryId, Paise>();
  for (const tx of transactions) {
    if (
      tx.kind === 'income' ||
      monthKeyOf(tx.occurredAt) !== month ||
      toIstDate(tx.occurredAt).day > throughDay
    ) {
      continue;
    }
    totals.set(
      tx.categoryId,
      sumPaise([totals.get(tx.categoryId) ?? 0, signedSpend(tx)]),
    );
  }
  return totals;
}

/**
 * Analytics for `month` as seen at `now`. Future months are rejected: there is
 * nothing to analyse yet. The current month covers the 1st to today and is
 * compared with the same days of the previous month (clamped to that month's
 * length); a past month is compared with the whole previous month.
 */
export function monthAnalytics(
  transactions: readonly Transaction[],
  month: MonthKey,
  now: string,
): MonthAnalytics {
  const { year, month: m } = parseMonth(month);
  const currentMonth = monthKeyOf(now);
  if (month > currentMonth) {
    throw new RangeError(`Month ${month} is in the future`);
  }
  const isCurrent = month === currentMonth;
  const lastDay = daysInMonth(year, m);
  const throughDay = isCurrent ? toIstDate(now).day : lastDay;

  // Totals and the previous-month window come from monthSummary, so the
  // summary and analytics can never disagree on "spent".
  const summary = monthSummary(
    transactions,
    month,
    isCurrent ? { throughDay } : {},
  );

  const previousMonth = shiftMonth(month, -1);
  const prev = parseMonth(previousMonth);
  const previousLength = daysInMonth(prev.year, prev.month);
  // A past month is compared with the whole previous month, even when that
  // one is longer (April's 30 days vs all 31 of March).
  const previousDay = isCurrent
    ? Math.min(throughDay, previousLength)
    : previousLength;
  const previousWhole = previousDay === previousLength;
  const previousHasRecords = transactions.some(
    tx =>
      tx.kind !== 'income' &&
      monthKeyOf(tx.occurredAt) === previousMonth &&
      toIstDate(tx.occurredAt).day <= previousDay,
  );
  const current = netByCategory(transactions, month, throughDay);
  const previous = netByCategory(transactions, previousMonth, previousDay);

  const positive = [...current].filter(([, net]) => net > 0);
  const positiveTotal = sumPaise(positive.map(([, net]) => net));
  const maxNet = Math.max(0, ...positive.map(([, net]) => net));
  const categories: AnalyticsCategory[] = [...current]
    // A category whose spends and refunds cancel out says nothing; leave it out.
    .filter(([, net]) => net !== 0)
    .map(([categoryId, net]) => ({
      categoryId,
      net,
      previous: previous.get(categoryId) ?? 0,
      share: net > 0 ? net / positiveTotal : 0,
      fraction: net > 0 ? net / maxNet : 0,
    }))
    .sort((a, b) => {
      // Spending first (largest first), then refunds (largest refund first).
      const aSpent = a.net > 0 ? 1 : 0;
      const bSpent = b.net > 0 ? 1 : 0;
      if (aSpent !== bSpent) {
        return bSpent - aSpent;
      }
      return (
        Math.abs(b.net) - Math.abs(a.net) ||
        a.categoryId.localeCompare(b.categoryId)
      );
    });

  const byDay = new Array<Paise>(lastDay).fill(0);
  for (const tx of transactions) {
    if (tx.kind === 'income' || monthKeyOf(tx.occurredAt) !== month) {
      continue;
    }
    const { day } = toIstDate(tx.occurredAt);
    if (day > throughDay) {
      continue; // matches the totals, which stop at today
    }
    byDay[day - 1] = sumPaise([byDay[day - 1], signedSpend(tx)]);
  }
  const daily: AnalyticsDay[] = byDay.map((net, i) => ({
    day: i + 1,
    net,
    future: i + 1 > throughDay,
  }));
  let highestDay: MonthAnalytics['highestDay'] = null;
  for (const d of daily) {
    // Strictly greater keeps the earliest day on a tie.
    if (d.net > 0 && (highestDay === null || d.net > highestDay.net)) {
      highestDay = { day: d.day, net: d.net };
    }
  }

  const trendMonths = Array.from({ length: TREND_MONTHS }, (_, i) =>
    shiftMonth(month, i - (TREND_MONTHS - 1)),
  );
  const totals = trendMonths.map(key => monthlyTotals(transactions, key));
  const trend = trendMonths.map((key, i) =>
    // The current month uses the same 1st-to-today window as the totals, so
    // "so far" is one number everywhere on the screen.
    key === currentMonth
      ? { month: key, spent: summary.spent, income: summary.income }
      : { month: key, spent: totals[i].expenses, income: totals[i].income },
  );

  return {
    month,
    isCurrent,
    throughDay,
    spent: summary.spent,
    income: summary.income,
    leftOver: summary.leftOver,
    previousSpent: summary.previousSpent,
    partial: summary.partial,
    previousMonth,
    previousWhole,
    previousHasRecords,
    categories,
    daily,
    highestDay,
    trend,
  };
}
