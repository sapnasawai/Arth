import { buildMockDashboardData } from '../../features/dashboard/mocks/mockDashboardData';
import type { SqlDatabase } from '../db/SqlDatabase';
import { SETTING_MONTHLY_BUDGET } from '../repositories/localDashboardRepository';
import {
  insertAccount,
  insertBill,
  insertBillPayment,
  insertTransaction,
  setSetting,
} from '../repositories/rows';

/**
 * Fills an EMPTY database with synthetic data so development builds have
 * something to show. Called only when `__DEV__` is true, so it never runs in
 * release builds that real users install.
 */
export async function seedDevDataIfEmpty(
  db: SqlDatabase,
  now: string,
): Promise<boolean> {
  const { rows } = await db.execute('SELECT COUNT(*) AS n FROM accounts');
  if (Number(rows[0]?.n) > 0) {
    return false;
  }
  const data = buildMockDashboardData(now);
  await db.transaction(async tx => {
    for (const account of data.accounts) {
      await insertAccount(tx, account);
    }
    for (const transaction of data.transactions) {
      await insertTransaction(tx, transaction, now);
    }
    for (const bill of data.recurringBills) {
      await insertBill(tx, bill);
    }
    for (const payment of data.billPayments) {
      await insertBillPayment(tx, payment, now);
    }
    await setSetting(tx, SETTING_MONTHLY_BUDGET, String(data.monthlyBudget));
  });
  return true;
}
