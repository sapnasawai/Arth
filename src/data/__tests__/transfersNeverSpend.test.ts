import { monthAnalytics } from '../../core/analytics';
import { monthKeyOf } from '../../core/dates';
import { generateInsights, monthSummary } from '../../core/insights';
import { buildBudgetsModel } from '../../features/budgets/model/buildBudgetsModel';
import { buildDashboardModel } from '../../features/dashboard/model/buildDashboardModel';
import { migrate } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import { seedDevDataIfEmpty } from '../dev/seedDevData';
import { createBillRepository } from '../repositories/billRepository';
import { createBudgetRepository } from '../repositories/budgetRepository';
import { createCaptureRepository } from '../repositories/captureRepository';
import { createLocalDashboardRepository } from '../repositories/localDashboardRepository';
import { createTransferRepository } from '../repositories/transferRepository';
import { createNodeSqliteDatabase } from '../testing/nodeSqliteDatabase';

/**
 * F1: a transfer is neither spending nor income. Every number built from
 * spends and income must be identical before and after transfers are logged;
 * only the two accounts' balances may change.
 */

const NOW = '2026-12-15T08:30:00Z';
const GPAY = 'com.google.android.apps.nbu.paisa.user';

async function setup() {
  const db: SqlDatabase = createNodeSqliteDatabase();
  await db.execute('PRAGMA foreign_keys = ON');
  await migrate(db);
  await seedDevDataIfEmpty(db, NOW); // synthetic dev data
  const getDb = async () => db;
  return {
    db,
    dashboard: createLocalDashboardRepository(getDb),
    budgets: createBudgetRepository(getDb),
    bills: createBillRepository(getDb, () => NOW),
    captures: createCaptureRepository(getDb, () => NOW),
    transfers: createTransferRepository(getDb, () => NOW),
  };
}

type Setup = Awaited<ReturnType<typeof setup>>;

/** Everything derived from spends and income, as each screen computes it. */
async function spendAndIncomeNumbers(s: Setup) {
  const data = await s.dashboard.getDashboardData();
  const { balances, ...home } = buildDashboardModel(data, NOW);
  const budgetData = await s.budgets.getBudgetData();
  const month = monthKeyOf(NOW);
  return {
    balances,
    rest: {
      home,
      budgets: buildBudgetsModel(budgetData, NOW),
      budgetTransactions: budgetData.transactions,
      summary: monthSummary(data.transactions, month),
      analytics: monthAnalytics(data.transactions, month, NOW),
      insights: generateInsights(data.transactions, NOW),
      billCandidates: await s.bills.listLinkCandidates('bill-phone'),
    },
  };
}

describe('transfers never count as spend or income', () => {
  it('leaves totals, budgets, safe-to-spend, insights, analytics and bills unchanged', async () => {
    const s = await setup();
    const before = await spendAndIncomeNumbers(s);

    // Same day as the seeded spends, in the current month, with amounts
    // matching common spends, so any leak would show.
    await s.transfers.addTransfer({
      fromAccountId: 'acc-savings',
      toAccountId: 'acc-cash',
      amount: 2_000_00,
      occurredAt: '2026-12-15T06:00:00Z',
      note: 'ATM',
    });
    await s.transfers.addTransfer({
      fromAccountId: 'acc-savings',
      toAccountId: 'acc-wallet',
      amount: 500_00,
      occurredAt: '2026-12-14T06:00:00Z',
    });
    await s.transfers.addTransfer({
      fromAccountId: 'acc-savings',
      toAccountId: 'acc-card',
      amount: 1_000_00,
      occurredAt: '2026-12-10T06:00:00Z',
      note: 'Card bill',
    });

    const after = await spendAndIncomeNumbers(s);
    expect(after.rest).toEqual(before.rest);
    // Only balances moved: bank → cash/wallet keeps "available" the same; the
    // card payment lowers both available and the card due by ₹1,000.
    expect(after.balances).toEqual({
      available: before.balances.available - 1_000_00,
      creditCardDue: before.balances.creditCardDue - 1_000_00,
      creditCardCredit: 0,
    });
  });

  it('a capture never matches a transfer as an "already logged?" duplicate', async () => {
    const s = await setup();
    await s.transfers.addTransfer({
      fromAccountId: 'acc-savings',
      toAccountId: 'acc-wallet',
      amount: 777_00,
      occurredAt: '2026-12-15T08:25:00Z',
    });
    await s.captures.ingest([
      {
        packageName: GPAY,
        title: 'Payment',
        text: '₹777 paid to Test Corner Cafe',
        postedAt: '2026-12-15T08:28:00Z',
      },
    ]);
    const [pending] = await s.captures.listPending();
    expect(pending.amount).toBe(777_00);
    expect(pending.possibleDuplicate).toBeNull();
  });
});
