import { daysRemainingInMonth } from './dates';
import { assertPaise } from './money';
import type { Paise } from './types';

export interface DailyAllowanceInput {
  monthlyBudget: Paise;
  /** Net spending so far this month (expenses minus refunds). */
  spentThisMonth: Paise;
  /** Bills still due this month (rent, EMIs, subscriptions). */
  upcomingBills: Paise;
  /** Current instant, UTC ISO-8601. Passed in rather than read from the clock so results are testable. */
  now: string;
}

export type DailyAllowance =
  | {
      status: 'on_track';
      perDay: Paise;
      remainingThisMonth: Paise;
      daysRemaining: number;
    }
  | {
      status: 'limit_reached';
      /** How far past the budget the user is; 0 when exactly at it. */
      overBy: Paise;
      daysRemaining: number;
    };

/**
 * The headline number: how much the user can safely spend each remaining day.
 *
 *   (monthly budget − spent so far − upcoming bills) ÷ days remaining
 */
export function calculateDailyAllowance(
  input: DailyAllowanceInput,
): DailyAllowance {
  const budget = assertPaise(input.monthlyBudget);
  const spent = assertPaise(input.spentThisMonth);
  const bills = assertPaise(input.upcomingBills);
  if (budget < 0 || bills < 0) {
    throw new RangeError('Budget and upcoming bills cannot be negative');
  }

  const daysRemaining = daysRemainingInMonth(input.now);
  const remaining = budget - spent - bills;

  if (remaining <= 0) {
    // Math.abs, not unary minus: -0 would otherwise leak out when exactly at budget.
    return {
      status: 'limit_reached',
      overBy: Math.abs(remaining),
      daysRemaining,
    };
  }
  return {
    status: 'on_track',
    // Round down: overstating a safe-to-spend amount is worse than understating it.
    perDay: Math.floor(remaining / daysRemaining),
    remainingThisMonth: remaining,
    daysRemaining,
  };
}
