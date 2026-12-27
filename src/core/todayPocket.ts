import { calculateDailyAllowance } from './dailyAllowance';
import { dayKeyOf, daysRemainingInMonth, monthKeyOf } from './dates';
import { assertPaise, sumPaise } from './money';
import { monthlyTotals } from './summaries';
import type { Paise, Transaction } from './types';

export interface TodayPocketInput {
  /** The standing monthly budget; 0 (or less) means "not set". */
  monthlyBudget: Paise;
  transactions: readonly Transaction[];
  /** This month's bills not yet marked paid (committed, F2). */
  upcomingBills: Paise;
  /**
   * Spends linked to a bill payment ("Mark paid"). Paying a committed bill
   * isn't everyday spending, so it never drains today's pocket.
   */
  billPaymentTransactionIds: ReadonlySet<string>;
  /** Current instant, UTC ISO-8601. */
  now: string;
}

export type TodayPocket =
  | {
      status: 'no_budget';
      spentToday: Paise;
    }
  | {
      /** Nothing is left this month, even counting today's refunds. */
      status: 'month_used_up';
      /** How far the month is past its budget now; 0 when exactly at it. */
      overBy: Paise;
      spentToday: Paise;
      daysRemaining: number;
    }
  | {
      status: 'open';
      /**
       * What today started with. Fixed against today's everyday spending;
       * changes to bills, the budget or earlier days recompute it.
       */
      allowance: Paise;
      /**
       * Today's everyday expenses less today's refunds, never below 0: a
       * refund beyond today's spending counts as "before today" instead.
       */
      spentToday: Paise;
      /** allowance − spentToday. Negative means over today's limit. */
      left: Paise;
      /** Over today's limit by this much; 0 when not over. */
      overToday: Paise;
      /**
       * left ÷ allowance for the arc, from 1 (full) down; negative when over
       * the limit. Not money: only drawn, never shown.
       */
      fraction: number;
      daysRemaining: number;
    };

/**
 * "Today's pocket" on Home: what today started with, what was spent today,
 * and what's left until midnight (FINANCIAL_DOMAIN.md §4a).
 *
 *   spentToday = today's expenses (not bill payments) − today's refunds, floored at 0
 *   allowance  = floor((budget − (spent this month − spentToday) − unpaid bills) ÷ days left incl. today)
 *   left       = allowance − spentToday
 *
 * Today's spending doesn't shrink the allowance; only `left` drains. A spend
 * that pays a bill counts as "before today", like the bill it replaces, and so
 * does any refund beyond today's spending: it's spread over the days left
 * instead of inflating today (conservative: never "₹11,500 of ₹1,500").
 */
export function calculateTodayPocket(input: TodayPocketInput): TodayPocket {
  const budget = assertPaise(input.monthlyBudget);
  const bills = assertPaise(input.upcomingBills);
  const today = dayKeyOf(input.now);
  const month = monthKeyOf(input.now);

  let expensesToday = 0;
  let refundsToday = 0;
  for (const tx of input.transactions) {
    if (tx.kind === 'income' || dayKeyOf(tx.occurredAt) !== today) {
      continue;
    }
    if (tx.kind === 'refund') {
      refundsToday = sumPaise([refundsToday, tx.amount]);
    } else if (!input.billPaymentTransactionIds.has(tx.id)) {
      expensesToday = sumPaise([expensesToday, tx.amount]);
    }
  }
  const spentToday = expensesToday - Math.min(refundsToday, expensesToday);

  if (budget <= 0) {
    return { status: 'no_budget', spentToday };
  }

  const spentThisMonth = monthlyTotals(input.transactions, month).expenses;
  const remainingNow = budget - spentThisMonth - bills;
  const startOfDay = calculateDailyAllowance({
    monthlyBudget: budget,
    spentThisMonth: spentThisMonth - spentToday,
    upcomingBills: bills,
    now: input.now,
  });
  const daysRemaining = daysRemainingInMonth(input.now);

  if (startOfDay.status === 'limit_reached') {
    if (remainingNow <= 0) {
      return {
        status: 'month_used_up',
        // Math.max, not a ternary on sign: keeps -0 out when exactly at budget.
        overBy: Math.max(0, -remainingNow),
        spentToday,
        daysRemaining,
      };
    }
    // Something is left now although nothing was at the start of the day.
    // Unreachable while spentToday ≥ 0 (start-of-day remaining ≥ remaining
    // now), but if that ever changes, never call the month used up while
    // Budgets shows money left: an empty pocket, capped at what's left.
    const left = Math.min(-spentToday, remainingNow);
    return {
      status: 'open',
      allowance: 0,
      spentToday,
      left,
      overToday: Math.max(0, -left),
      fraction: emptyPocketFraction(left),
      daysRemaining,
    };
  }

  const allowance = startOfDay.perDay;
  const left = allowance - spentToday;
  return {
    status: 'open',
    allowance,
    spentToday,
    left,
    overToday: Math.max(0, -left),
    fraction: allowance > 0 ? left / allowance : emptyPocketFraction(left),
    daysRemaining,
  };
}

/** A ₹0 allowance: over if anything was spent, otherwise empty (or full if money came back). */
function emptyPocketFraction(left: Paise): number {
  return left > 0 ? 1 : left < 0 ? -1 : 0;
}

/**
 * "Left" for display, rounded DOWN to whole rupees, so the screen never
 * shows more than is really left (₹99.60 shows as ₹99). Negative becomes 0.
 */
export function leftForDisplay(left: Paise): Paise {
  assertPaise(left);
  return left <= 0 ? 0 : Math.floor(left / 100) * 100;
}

/**
 * "Over today's limit" for display, rounded UP to whole rupees, so going
 * over by a few paise still reads "₹1 over", never "₹0 over".
 */
export function overForDisplay(over: Paise): Paise {
  assertPaise(over);
  return over <= 0 ? 0 : Math.ceil(over / 100) * 100;
}
