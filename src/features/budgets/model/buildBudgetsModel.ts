import {
  budgetProgress,
  categoryBudgetRows,
  totalCategoryLimits,
  type BudgetProgress,
  type CategoryBudgetRow,
} from '../../../core/budgets';
import { monthKeyOf } from '../../../core/dates';
import { sumPaise } from '../../../core/money';
import { categoryBreakdown, monthlyTotals } from '../../../core/summaries';
import type { Paise } from '../../../core/types';
import type { BudgetData } from '../../../data/repositories/budgetRepository';
import { upcomingBillsFor } from '../../dashboard/model/buildDashboardModel';

export interface BudgetsModel {
  monthlyBudget: Paise | null;
  /** Net spend so far this IST month (expenses minus refunds). */
  spentThisMonth: Paise;
  upcomingBillsTotal: Paise;
  /** Spent plus bills still due, against the monthly budget. Null without one. */
  overall: BudgetProgress | null;
  categories: CategoryBudgetRow[];
  /** Category limits add up to more than the monthly budget. */
  limitsExceedBudget: boolean;
}

/** Pure: everything the Budgets screen shows, computed from stored data. */
export function buildBudgetsModel(data: BudgetData, now: string): BudgetsModel {
  const month = monthKeyOf(now);
  const spentThisMonth = monthlyTotals(data.transactions, month).expenses;
  const upcoming = upcomingBillsFor(data.recurringBills, now);
  const upcomingBillsTotal = sumPaise(upcoming.map(bill => bill.amount));
  return {
    monthlyBudget: data.monthlyBudget,
    spentThisMonth,
    upcomingBillsTotal,
    // Same basis as safe-to-spend: money already spent plus money committed.
    overall:
      data.monthlyBudget === null
        ? null
        : budgetProgress(
            spentThisMonth,
            data.monthlyBudget,
            upcomingBillsTotal,
          ),
    categories: categoryBudgetRows(
      data.categoryLimits,
      categoryBreakdown(data.transactions, month),
      upcoming.map(bill => ({
        categoryId: bill.categoryId,
        amount: bill.amount,
      })),
    ),
    limitsExceedBudget:
      data.monthlyBudget !== null &&
      totalCategoryLimits(data.categoryLimits) > data.monthlyBudget,
  };
}
