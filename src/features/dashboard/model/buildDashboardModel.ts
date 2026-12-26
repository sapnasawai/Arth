import {
  calculateDailyAllowance,
  type DailyAllowance,
} from '../../../core/dailyAllowance';
import { monthKeyOf, recentMonthKeys, toIstDate } from '../../../core/dates';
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
import { generateInsights, type Insight } from '../../../core/insights';
import {
  CATEGORY_IDS,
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
  upcomingBills: RecurringBill[];
  upcomingBillsTotal: Paise;
  allowance: DailyAllowance;
  /** Budget used so far, including bills still due; may exceed 1. */
  budgetUsedFraction: number;
  topCategories: CategorySpend[];
  monthly: MonthSpend[];
  recent: Transaction[];
  insights: Insight[];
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
  const today = toIstDate(now).day;
  const thisMonth = monthlyTotals(data.transactions, month);

  // A bill counts as upcoming until its due day; on or after that day the
  // payment shows up as a transaction instead.
  const upcomingBills = data.recurringBills.filter(bill => bill.dueDay > today);
  const upcomingBillsTotal = sumPaise(upcomingBills.map(bill => bill.amount));

  const committed = thisMonth.expenses + upcomingBillsTotal;
  return {
    balances: summariseBalances(data.accounts),
    accountCount: data.accounts.length,
    thisMonth,
    monthlyBudget: data.monthlyBudget,
    upcomingBills,
    upcomingBillsTotal,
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
