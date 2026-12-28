import { monthKeyOf, toIstDate } from '../../../core/dates';
import { sumPaise } from '../../../core/money';
import {
  monthlyTotals,
  recentTransactions,
  summariseBalances,
  type BalanceSummary,
  type MonthlyTotals,
} from '../../../core/summaries';
import {
  calculateTodayPocket,
  type TodayPocket,
} from '../../../core/todayPocket';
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
  /** Home's signature: today's allowance, spent today and what's left. */
  pocket: TodayPocket;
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

const RECENT_COUNT = 5;

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Home's title, the IST date: "Tuesday, 1 Dec". Hand-written so it's identical everywhere. */
export function homeDateTitle(now: string): string {
  const { year, month, day } = toIstDate(now);
  const weekday =
    WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${weekday}, ${day} ${MONTHS[month - 1]}`;
}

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

  return {
    balances: summariseBalances(data.accounts),
    accountCount: data.accounts.length,
    thisMonth,
    monthlyBudget: data.monthlyBudget,
    upcomingBills,
    upcomingBillsTotal,
    overdueBills: billRows.filter(r => r.status === 'overdue').length,
    pocket: calculateTodayPocket({
      monthlyBudget: data.monthlyBudget,
      transactions: data.transactions,
      upcomingBills: upcomingBillsTotal,
      billPaymentTransactionIds: new Set(
        data.billPayments.map(payment => payment.transactionId),
      ),
      now,
    }),
    recent: recentTransactions(data.transactions, RECENT_COUNT),
    // Category names stand in for a merchant when a spend has no note.
    insights: generateInsights(data.transactions, now, {
      ignoreMerchants: CATEGORY_IDS.map(categoryLabel),
    }),
  };
}
