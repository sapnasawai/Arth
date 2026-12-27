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
      /** Nothing was left for today even before today's spending. */
      status: 'month_used_up';
      /** How far the month is past its budget now; 0 when exactly at it. */
      overBy: Paise;
      spentToday: Paise;
      daysRemaining: number;
    }
  | {
      status: 'open';
      /** What today started with: fixed for the day, refills at IST midnight. */
      allowance: Paise;
      /** Net everyday spending today (expenses − refunds); can be negative. */
      spentToday: Paise;
      /** allowance − spentToday. Negative means over today's limit. */
      left: Paise;
      /** Over today's limit by this much; 0 when not over. */
      overToday: Paise;
      /**
       * left ÷ allowance for the arc. Not money: only drawn, never shown.
       * Negative when over the limit; may exceed 1 after a refund.
       */
      fraction: number;
      daysRemaining: number;
    };

/**
 * "Today's pocket" on Home: what today started with, what was spent today,
 * and what's left until midnight (FINANCIAL_DOMAIN.md §5).
 *
 *   allowance  = floor((budget − spent before today − unpaid bills) ÷ days left incl. today)
 *   spentToday = today's expenses − today's refunds, excluding bill payments
 *   left       = allowance − spentToday
 *
 * The allowance is computed as at the start of the IST day, so it doesn't
 * shrink as the user spends today; only `left` does. A spend that pays a
 * bill counts as "before today", like the bill it replaces.
 */
export function calculateTodayPocket(input: TodayPocketInput): TodayPocket {
  const budget = assertPaise(input.monthlyBudget);
  const bills = assertPaise(input.upcomingBills);
  const today = dayKeyOf(input.now);
  const month = monthKeyOf(input.now);

  let spentToday = 0;
  for (const tx of input.transactions) {
    if (tx.kind === 'income' || dayKeyOf(tx.occurredAt) !== today) {
      continue;
    }
    if (tx.kind === 'refund') {
      spentToday = sumPaise([spentToday, -tx.amount]);
    } else if (!input.billPaymentTransactionIds.has(tx.id)) {
      spentToday = sumPaise([spentToday, tx.amount]);
    }
  }

  if (budget <= 0) {
    return { status: 'no_budget', spentToday };
  }

  const spentThisMonth = monthlyTotals(input.transactions, month).expenses;
  const startOfDay = calculateDailyAllowance({
    monthlyBudget: budget,
    spentThisMonth: spentThisMonth - spentToday,
    upcomingBills: bills,
    now: input.now,
  });

  if (startOfDay.status === 'limit_reached') {
    const remainingNow = budget - spentThisMonth - bills;
    return {
      status: 'month_used_up',
      // Math.max, not a ternary on sign: keeps -0 out when exactly at budget.
      overBy: Math.max(0, -remainingNow),
      spentToday,
      daysRemaining: daysRemainingInMonth(input.now),
    };
  }

  const allowance = startOfDay.perDay;
  const left = allowance - spentToday;
  let fraction: number;
  if (allowance > 0) {
    fraction = left / allowance;
  } else {
    // A ₹0 allowance (less than a paisa a day left): full only if a refund
    // put money back, empty if nothing moved, over if anything was spent.
    fraction = left > 0 ? 1 : left < 0 ? -1 : 0;
  }
  return {
    status: 'open',
    allowance,
    spentToday,
    left,
    overToday: Math.max(0, -left),
    fraction,
    daysRemaining: startOfDay.daysRemaining,
  };
}
