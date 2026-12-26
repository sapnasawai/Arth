import type { CategoryLimits } from '../../core/budgets';
import { MAX_ENTRY_PAISE, assertPaise } from '../../core/money';
import {
  CATEGORY_IDS,
  type CategoryId,
  type BillPayment,
  type Paise,
  type RecurringBill,
  type Transaction,
} from '../../core/types';
import type { SqlDatabase } from '../db/SqlDatabase';
import { SETTING_MONTHLY_BUDGET } from './localDashboardRepository';
import {
  BILL_PAYMENTS_SQL,
  parseStoredBudget,
  rowToBill,
  rowToBillPayment,
  rowToTransaction,
  setSetting,
} from './rows';

export interface BudgetData {
  /** Null until the user sets one. */
  monthlyBudget: Paise | null;
  categoryLimits: CategoryLimits;
  transactions: Transaction[];
  recurringBills: RecurringBill[];
  billPayments: BillPayment[];
}

export interface BudgetRepository {
  getBudgetData(): Promise<BudgetData>;
  /** Null removes the budget. */
  setMonthlyBudget(amount: Paise | null): Promise<void>;
  /** Null removes the category's limit. */
  setCategoryLimit(categoryId: CategoryId, amount: Paise | null): Promise<void>;
}

function validLimit(amount: Paise): Paise {
  if (assertPaise(amount) <= 0 || amount > MAX_ENTRY_PAISE) {
    throw new RangeError('A budget must be more than ₹0 and at most ₹1 crore');
  }
  return amount;
}

function isCategoryId(value: unknown): value is CategoryId {
  return (CATEGORY_IDS as readonly unknown[]).includes(value);
}

export function createBudgetRepository(
  getDb: () => Promise<SqlDatabase>,
): BudgetRepository {
  return {
    async getBudgetData() {
      const db = await getDb();
      const [budget, limits, transactions, bills, payments] = await Promise.all(
        [
          db.execute('SELECT value FROM settings WHERE key = ?', [
            SETTING_MONTHLY_BUDGET,
          ]),
          db.execute('SELECT category_id, amount_paise FROM category_budgets'),
          db.execute('SELECT * FROM transactions ORDER BY occurred_at'),
          db.execute('SELECT * FROM recurring_bills ORDER BY due_day'),
          db.execute(BILL_PAYMENTS_SQL),
        ],
      );
      // Validated on read: storage is a boundary too.
      const monthlyBudget = parseStoredBudget(budget.rows[0]?.value);
      const categoryLimits: CategoryLimits = {};
      for (const row of limits.rows) {
        if (isCategoryId(row.category_id)) {
          categoryLimits[row.category_id] = assertPaise(
            Number(row.amount_paise),
          );
        }
      }
      return {
        monthlyBudget,
        categoryLimits,
        transactions: transactions.rows.map(rowToTransaction),
        recurringBills: bills.rows.map(rowToBill),
        billPayments: payments.rows.map(rowToBillPayment),
      };
    },

    async setMonthlyBudget(amount) {
      const db = await getDb();
      if (amount === null) {
        await db.execute('DELETE FROM settings WHERE key = ?', [
          SETTING_MONTHLY_BUDGET,
        ]);
        return;
      }
      await setSetting(db, SETTING_MONTHLY_BUDGET, String(validLimit(amount)));
    },

    async setCategoryLimit(categoryId, amount) {
      if (!isCategoryId(categoryId)) {
        throw new RangeError('Unknown category');
      }
      const db = await getDb();
      if (amount === null) {
        await db.execute('DELETE FROM category_budgets WHERE category_id = ?', [
          categoryId,
        ]);
        return;
      }
      await db.execute(
        `INSERT INTO category_budgets (category_id, amount_paise) VALUES (?, ?)
         ON CONFLICT (category_id) DO UPDATE SET amount_paise = excluded.amount_paise`,
        [categoryId, validLimit(amount)],
      );
    },
  };
}
