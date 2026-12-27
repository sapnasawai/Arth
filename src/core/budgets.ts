import { assertPaise, sumPaise } from './money';
import { CATEGORY_IDS, type CategoryId, type Paise } from './types';
import type { CategorySpend } from './summaries';

/** Spending at or past this share of a limit is shown as a warning. */
export const NEAR_LIMIT_FRACTION = 0.8;

export type BudgetStatus = 'none' | 'under' | 'near' | 'over';

export type CategoryLimits = Partial<Record<CategoryId, Paise>>;

export interface BudgetProgress {
  limit: Paise | null;
  /** Net spend so far; negative when refunds outweigh spending. */
  spent: Paise;
  /** Bills still due this month that will use this budget. */
  billsDue: Paise;
  /** limit − spent − billsDue; negative when over. Null without a limit. */
  remaining: Paise | null;
  /** (spent + billsDue) ÷ limit, for a progress bar; may exceed 1. Null without a limit. */
  fraction: number | null;
  status: BudgetStatus;
}

/**
 * Progress against a limit on the same basis as safe-to-spend: money already
 * spent plus bills still due. Counting bills here keeps a category's "left"
 * from promising money a known bill will take.
 */
export function budgetProgress(
  spent: Paise,
  limit: Paise | null,
  billsDue: Paise = 0,
): BudgetProgress {
  assertPaise(spent);
  if (assertPaise(billsDue) < 0) {
    throw new RangeError('Bills due cannot be negative');
  }
  if (limit === null) {
    return {
      limit,
      spent,
      billsDue,
      remaining: null,
      fraction: null,
      status: 'none',
    };
  }
  if (assertPaise(limit) <= 0) {
    throw new RangeError('A budget limit must be positive');
  }
  const used = sumPaise([Math.max(spent, 0), billsDue]);
  const remaining = limit - spent - billsDue;
  const fraction = used / limit;
  const status: BudgetStatus =
    remaining < 0 ? 'over' : fraction >= NEAR_LIMIT_FRACTION ? 'near' : 'under';
  return { limit, spent, billsDue, remaining, fraction, status };
}

export interface CategoryBudgetRow extends BudgetProgress {
  categoryId: CategoryId;
}

/**
 * One row per category, for the Budgets screen: those with a limit first
 * (most used first), then the rest by spend plus bills due. Every category is
 * listed so a limit can be set on any of them.
 */
export function categoryBudgetRows(
  limits: CategoryLimits,
  spend: readonly CategorySpend[],
  billsDue: readonly CategorySpend[] = [],
): CategoryBudgetRow[] {
  const spentBy = new Map(spend.map(s => [s.categoryId, s.amount]));
  const billsBy = new Map<CategoryId, Paise>();
  for (const bill of billsDue) {
    billsBy.set(
      bill.categoryId,
      sumPaise([billsBy.get(bill.categoryId) ?? 0, bill.amount]),
    );
  }
  const rows = CATEGORY_IDS.map(categoryId => ({
    categoryId,
    ...budgetProgress(
      spentBy.get(categoryId) ?? 0,
      limits[categoryId] ?? null,
      billsBy.get(categoryId) ?? 0,
    ),
  }));
  return rows.sort((a, b) => {
    if ((a.limit === null) !== (b.limit === null)) {
      return a.limit === null ? 1 : -1;
    }
    const byUse = (b.fraction ?? 0) - (a.fraction ?? 0);
    return (
      byUse ||
      b.spent + b.billsDue - (a.spent + a.billsDue) ||
      a.categoryId.localeCompare(b.categoryId)
    );
  });
}

/** Total of all category limits, to warn when they exceed the monthly budget. */
export function totalCategoryLimits(limits: CategoryLimits): Paise {
  return sumPaise(Object.values(limits).filter((v): v is Paise => v != null));
}
