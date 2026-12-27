import type {
  DashboardData,
  DashboardRepository,
} from '../../features/dashboard/api/DashboardRepository';
import type { SqlDatabase } from '../db/SqlDatabase';
import {
  BILL_PAYMENTS_SQL,
  parseStoredBudget,
  rowToBillPayment,
  rowToAccount,
  rowToBill,
  rowToTransaction,
} from './rows';

export const SETTING_MONTHLY_BUDGET = 'monthly_budget_paise';

/** Dashboard data read from the on-device database. */
export function createLocalDashboardRepository(
  getDb: () => Promise<SqlDatabase>,
): DashboardRepository {
  return {
    async getDashboardData(): Promise<DashboardData> {
      const db = await getDb();
      const [accounts, transactions, bills, budget, payments] =
        await Promise.all([
          db.execute('SELECT * FROM accounts ORDER BY name'),
          db.execute('SELECT * FROM transactions ORDER BY occurred_at'),
          db.execute('SELECT * FROM recurring_bills ORDER BY due_day'),
          db.execute('SELECT value FROM settings WHERE key = ?', [
            SETTING_MONTHLY_BUDGET,
          ]),
          db.execute(BILL_PAYMENTS_SQL),
        ]);

      return {
        accounts: accounts.rows.map(rowToAccount),
        transactions: transactions.rows.map(rowToTransaction),
        recurringBills: bills.rows.map(rowToBill),
        billPayments: payments.rows.map(rowToBillPayment),
        // No (valid) budget → 0, which Home shows as "Set a monthly budget".
        monthlyBudget: parseStoredBudget(budget.rows[0]?.value) ?? 0,
      };
    },
  };
}
