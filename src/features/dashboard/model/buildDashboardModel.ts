import {
  calculateDailyAllowance,
  type DailyAllowance,
} from '../../../core/dailyAllowance';
import { monthKeyOf, recentMonthKeys } from '../../../core/dates';
import { sumPaise } from '../../../core/money';
import {
  categoryBreakdown,
  monthlyTotals,
  recentTransactions,
  spendByMonth,
  summariseBalances,
  type BalanceSummary,
  type CategorySpend,
  type MonthlyTotals,
  type MonthSpend,
} from '../../../core/summaries';
import { billsThisMonth, unpaidBills } from '../../../core/bills';
import { generateInsights, type Insight } from '../../../core/insights';
import {
  CATEGORY_IDS,
  type BillPayment,
  type Paise,
  type Transaction,
} from '../../../core/types';
import { categoryLabel } from '../../../ui/categoryMeta';
import type { DashboardData, RecurringBill } from '../api/DashboardRepository';

export interface DashboardModel {
  balances: BalanceSummary;
  accountCount: number;
  thisMonth: MonthlyTotals;
  monthlyBudget: Paise;
  /** Bills not yet marked paid this month (upcoming, due today or overdue). */
  upcomingBills: RecurringBill[];
  upcomingBillsTotal: Paise;
  /** Unpaid bills past their due day. */
  overdueBills: number;
  allowance: DailyAllowance;
  /** Budget used so far, including bills still due; may exceed 1. */
  budgetUsedFraction: number;
  topCategories: CategorySpend[];
  monthly: MonthSpend[];
  recent: Transaction[];
  insights: Insight[];
}

/**
 * Bills not yet marked paid this month: committed until the user marks them
 * paid (F2). Shared with Budgets so both screens commit the same bills.
 */
export function unpaidBillsFor(
  bills: readonly RecurringBill[],
  payments: readonly BillPayment[],
  now: string,
): RecurringBill[] {
  return unpaidBills(billsThisMonth(bills, payments, now));
}

const TOP_CATEGORIES = 5;
const RECENT_COUNT = 5;
const MONTHS_SHOWN = 6;

/**
 * Turns raw data into everything the dashboard shows. Pure: same input, same
 * output, so it is unit-tested without rendering anything.
 */
export function buildDashboardModel(
  data: DashboardData,
  now: string,
): DashboardModel {
  const month = monthKeyOf(now);
  const thisMonth = monthlyTotals(data.transactions, month);

  const billRows = billsThisMonth(data.recurringBills, data.billPayments, now);
  const upcomingBills = unpaidBills(billRows);
  const upcomingBillsTotal = sumPaise(upcomingBills.map(bill => bill.amount));

  const committed = thisMonth.expenses + upcomingBillsTotal;
  return {
    balances: summariseBalances(data.accounts),
    accountCount: data.accounts.length,
    thisMonth,
    monthlyBudget: data.monthlyBudget,
    upcomingBills,
    upcomingBillsTotal,
    overdueBills: billRows.filter(r => r.status === 'overdue').length,
    allowance: calculateDailyAllowance({
      monthlyBudget: data.monthlyBudget,
      spentThisMonth: thisMonth.expenses,
      upcomingBills: upcomingBillsTotal,
      now,
    }),
    budgetUsedFraction:
      data.monthlyBudget > 0 ? committed / data.monthlyBudget : 1,
    topCategories: categoryBreakdown(data.transactions, month).slice(
      0,
      TOP_CATEGORIES,
    ),
    monthly: spendByMonth(
      data.transactions,
      recentMonthKeys(now, MONTHS_SHOWN),
    ),
    recent: recentTransactions(data.transactions, RECENT_COUNT),
    // Category names stand in for a merchant when a spend has no note.
    insights: generateInsights(data.transactions, now, {
      ignoreMerchants: CATEGORY_IDS.map(categoryLabel),
    }),
  };
}
