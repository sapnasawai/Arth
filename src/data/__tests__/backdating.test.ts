/**
 * T8: choosing the date of a spend or income. Repository rules, and the effect
 * of a back-dated entry on every number that groups by IST day or month.
 * Synthetic data only.
 */
import { monthAnalytics } from '../../core/analytics';
import { monthKeyOf, occurredAtForEntryDate } from '../../core/dates';
import { groupByDay } from '../../core/transactionsByDay';
import { buildBudgetsModel } from '../../features/budgets/model/buildBudgetsModel';
import { buildDashboardModel } from '../../features/dashboard/model/buildDashboardModel';
import { migrate } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import { createBillRepository } from '../repositories/billRepository';
import { insertAccount } from '../repositories/rows';
import { createTransactionRepository } from '../repositories/transactionRepository';
import { createNodeSqliteDatabase } from '../testing/nodeSqliteDatabase';

// 27 Dec 2026, 14:00 IST.
const NOW = '2026-12-27T08:30:00.000Z';

async function setup() {
  const db: SqlDatabase = createNodeSqliteDatabase();
  await db.execute('PRAGMA foreign_keys = ON');
  await migrate(db);
  await insertAccount(db, {
    id: 'bank',
    name: 'Test Savings',
    kind: 'bank',
    currency: 'INR',
    balance: 10_000_00,
  });
  const getDb = async () => db;
  const repo = createTransactionRepository(getDb, () => NOW);
  const bills = createBillRepository(getDb, () => NOW);
  const balance = async () =>
    Number(
      (await db.execute("SELECT balance_paise FROM accounts WHERE id = 'bank'"))
        .rows[0].balance_paise,
    );
  return { db, repo, bills, balance };
}

const spend = (occurredAt?: string) => ({
  amount: 500_00,
  categoryId: 'food' as const,
  accountId: 'bank',
  merchant: 'Test Cafe',
  occurredAt,
});

const income = (occurredAt?: string) => ({
  amount: 40_000_00,
  accountId: 'bank',
  source: 'Salary',
  occurredAt,
});

const day = (year: number, month: number, d: number) =>
  occurredAtForEntryDate({ year, month, day: d }, NOW);

describe('dating a new entry', () => {
  it('defaults to now when no date is given', async () => {
    const { repo } = await setup();
    expect((await repo.addExpense(spend())).occurredAt).toBe(NOW);
    expect((await repo.addIncome(income())).occurredAt).toBe(NOW);
  });

  it('accepts a back-dated spend and income', async () => {
    const { repo } = await setup();
    const yesterday = day(2026, 12, 26);
    expect((await repo.addExpense(spend(yesterday))).occurredAt).toBe(
      yesterday,
    );
    const earliest = day(2025, 12, 1);
    expect((await repo.addIncome(income(earliest))).occurredAt).toBe(earliest);
  });

  it('allows a few minutes of clock skew but no future date', async () => {
    const { repo } = await setup();
    await expect(
      repo.addExpense(spend('2026-12-27T08:34:00.000Z')),
    ).resolves.toBeDefined();
    await expect(
      repo.addExpense(spend('2026-12-28T06:30:00.000Z')),
    ).rejects.toThrow('future');
    await expect(
      repo.addIncome(income('2026-12-27T09:00:00.000Z')),
    ).rejects.toThrow('future');
  });

  it('rejects dates before the limit and non-dates, saving nothing', async () => {
    const { repo, balance } = await setup();
    await expect(
      repo.addExpense(spend('2025-11-30T06:30:00.000Z')),
    ).rejects.toThrow('too far back');
    await expect(
      repo.addIncome(income('2025-11-30T06:30:00.000Z')),
    ).rejects.toThrow('too far back');
    await expect(repo.addExpense(spend('last week'))).rejects.toThrow(
      'Invalid date',
    );
    expect(await repo.listTransactions()).toEqual([]);
    expect(await balance()).toBe(10_000_00);
  });

  it('stores a slightly-ahead time as now, never in the next IST day', async () => {
    const { repo } = await setup();
    const saved = await repo.addExpense(spend('2026-12-27T08:34:00.000Z'));
    expect(saved.occurredAt).toBe(NOW);
  });

  it('normalises an offset instant to UTC and rejects loose date text', async () => {
    const { repo } = await setup();
    const saved = await repo.addExpense(spend('2026-12-20T12:00:00+05:30'));
    expect(saved.occurredAt).toBe('2026-12-20T06:30:00.000Z');
    expect((await repo.listTransactions())[0].occurredAt).toBe(
      '2026-12-20T06:30:00.000Z',
    );
    await expect(repo.addExpense(spend('Dec 1 2026'))).rejects.toThrow(
      'Invalid date',
    );
    await expect(repo.addIncome(income('2026-12-01'))).rejects.toThrow(
      'Invalid date',
    );
    const saved2 = await repo.addExpense(spend());
    await expect(
      repo.updateExpense(saved2.id, spend('2026-12-01')),
    ).rejects.toThrow('Invalid date');
  });

  it('moves the balance the same whatever the date', async () => {
    const { repo, balance } = await setup();
    await repo.addExpense(spend(day(2026, 1, 15)));
    expect(await balance()).toBe(9_500_00);
    await repo.addIncome(income(day(2026, 11, 30)));
    expect(await balance()).toBe(49_500_00);
  });
});

describe('re-dating an entry', () => {
  it('changes a spend’s date without moving the balance', async () => {
    const { repo, balance } = await setup();
    const saved = await repo.addExpense(spend());
    const updated = await repo.updateExpense(saved.id, {
      ...spend(day(2026, 12, 20)),
    });
    expect(updated.occurredAt).toBe('2026-12-20T06:30:00.000Z');
    expect((await repo.listTransactions())[0].occurredAt).toBe(
      '2026-12-20T06:30:00.000Z',
    );
    expect(await balance()).toBe(9_500_00);
  });

  it('changes an income’s date without moving the balance', async () => {
    const { repo, balance } = await setup();
    const saved = await repo.addIncome(income());
    const updated = await repo.updateIncome(saved.id, {
      ...income(day(2026, 11, 30)),
    });
    expect(updated.occurredAt).toBe('2026-11-30T06:30:00.000Z');
    expect(await balance()).toBe(50_000_00);
  });

  it('keeps the saved date when none is given', async () => {
    const { repo } = await setup();
    const saved = await repo.addExpense(spend(day(2026, 12, 3)));
    const updated = await repo.updateExpense(saved.id, {
      ...spend(),
      amount: 600_00,
    });
    expect(updated.occurredAt).toBe(saved.occurredAt);
  });

  it('rejects a new date in the future or past the limit, changing nothing', async () => {
    const { repo, balance } = await setup();
    const saved = await repo.addExpense(spend());
    await expect(
      repo.updateExpense(saved.id, {
        ...spend('2027-01-01T06:30:00.000Z'),
        amount: 1_00,
      }),
    ).rejects.toThrow('future');
    await expect(
      repo.updateExpense(saved.id, spend('2024-01-01T06:30:00.000Z')),
    ).rejects.toThrow('too far back');
    const [stored] = await repo.listTransactions();
    expect(stored).toMatchObject({ amount: 500_00, occurredAt: NOW });
    expect(await balance()).toBe(9_500_00);
  });

  it('lets an entry older than the limit be edited if its date is unchanged', async () => {
    // Saved long ago (e.g. last year's data), when it was within the limit.
    const db: SqlDatabase = createNodeSqliteDatabase();
    await db.execute('PRAGMA foreign_keys = ON');
    await migrate(db);
    await insertAccount(db, {
      id: 'bank',
      name: 'Test Savings',
      kind: 'bank',
      currency: 'INR',
      balance: 0,
    });
    const OLD = '2024-06-10T06:30:00.000Z';
    const then = createTransactionRepository(
      async () => db,
      () => '2024-06-10T08:00:00.000Z',
    );
    const saved = await then.addExpense(spend(OLD));
    const later = createTransactionRepository(
      async () => db,
      () => NOW,
    );
    const updated = await later.updateExpense(saved.id, {
      ...spend(OLD),
      amount: 700_00,
    });
    expect(updated).toMatchObject({ amount: 700_00, occurredAt: OLD });
  });

  it('unlinks a bill payment when a spend moves to another month', async () => {
    const { repo, bills, balance } = await setup();
    const rent = await bills.addBill({
      name: 'Test Rent',
      amount: 5_000_00,
      dueDay: 5,
      categoryId: 'rent',
    });
    await bills.markPaidWithNewSpend(rent.id, {
      amount: 5_000_00,
      accountId: 'bank',
      month: '2026-12',
    });
    const [paid] = await repo.listTransactions();
    const details = {
      amount: 5_000_00,
      categoryId: 'rent' as const,
      accountId: 'bank',
      merchant: 'Test Rent',
    };

    // Same month, different day: still pays December's rent.
    await repo.updateExpense(paid.id, {
      ...details,
      occurredAt: day(2026, 12, 1),
    });
    expect((await bills.getBillsData()).payments).toHaveLength(1);

    // Into November: no longer December's payment, so the bill is due again.
    await repo.updateExpense(paid.id, {
      ...details,
      occurredAt: day(2026, 11, 30),
    });
    expect((await bills.getBillsData()).payments).toEqual([]);
    expect(await balance()).toBe(5_000_00);
  });
});

describe('re-dating a bill paid late', () => {
  // 3 Jan 2027: December's rent is paid late, marked for December.
  const JAN_3 = '2027-01-03T06:00:00.000Z';

  async function paidLate() {
    const db: SqlDatabase = createNodeSqliteDatabase();
    await db.execute('PRAGMA foreign_keys = ON');
    await migrate(db);
    await insertAccount(db, {
      id: 'bank',
      name: 'Test Savings',
      kind: 'bank',
      currency: 'INR',
      balance: 50_000_00,
    });
    const getDb = async () => db;
    const repo = createTransactionRepository(getDb, () => JAN_3);
    const bills = createBillRepository(getDb, () => JAN_3);
    const rent = await bills.addBill({
      name: 'Test Rent',
      amount: 15_000_00,
      dueDay: 5,
      categoryId: 'rent',
    });
    await bills.markPaidWithNewSpend(rent.id, {
      amount: 15_000_00,
      accountId: 'bank',
      month: '2026-12',
    });
    const [paid] = await repo.listTransactions();
    const payments = async () =>
      (
        await db.execute('SELECT month, transaction_id FROM bill_payments')
      ).rows.map(r => r.month);
    const redate = (occurredAt: string) =>
      repo.updateExpense(paid.id, {
        amount: 15_000_00,
        categoryId: 'rent',
        accountId: 'bank',
        merchant: 'Test Rent',
        occurredAt,
      });
    return { payments, redate, paid };
  }

  it('stays paid when the spend is moved into the bill’s own month', async () => {
    const { payments, redate, paid } = await paidLate();
    expect(monthKeyOf(paid.occurredAt)).toBe('2027-01');
    await redate('2026-12-31T06:30:00.000Z');
    expect(await payments()).toEqual(['2026-12']);
  });

  it('is unmarked when the spend moves to a month that can’t pay it', async () => {
    const { payments, redate } = await paidLate();
    await redate('2026-11-30T06:30:00.000Z');
    expect(await payments()).toEqual([]);
  });
});

describe('where a back-dated entry counts', () => {
  async function withEntries() {
    const ctx = await setup();
    // Today, earlier this month, and late on the last day of last month.
    await ctx.repo.addExpense({ ...spend(), amount: 100_00 });
    await ctx.repo.addExpense({ ...spend(day(2026, 12, 2)), amount: 250_00 });
    await ctx.repo.addExpense({
      ...spend(day(2026, 11, 30)),
      amount: 1_000_00,
      categoryId: 'shopping',
    });
    await ctx.repo.addIncome(income(day(2026, 11, 30)));
    const transactions = await ctx.repo.listTransactions();
    return { ...ctx, transactions };
  }

  it('lands in its own IST day in the transactions list', async () => {
    const { transactions } = await withEntries();
    const groups = groupByDay(transactions);
    expect(groups.map(g => g.dayKey)).toEqual([
      '2026-12-27',
      '2026-12-02',
      '2026-11-30',
    ]);
    expect(groups[2]).toMatchObject({ spent: 1_000_00, received: 40_000_00 });
  });

  it('counts a back-dated spend this month in spent and safe-to-spend, but not last month’s', async () => {
    const { transactions } = await withEntries();
    const dashboard = buildDashboardModel(
      {
        accounts: [],
        transactions,
        monthlyBudget: 31_000_00,
        recurringBills: [],
        billPayments: [],
      },
      NOW,
    );
    // 100 today + 250 on the 2nd; November's 1,000 and income don't count.
    expect(dashboard.thisMonth).toEqual({ expenses: 350_00, income: 0 });
    // Today's pocket: (31,000 − 250 before today) ÷ 5 days left (27–31 Dec),
    // and today's 100 comes out of it.
    expect(dashboard.pocket).toMatchObject({
      status: 'open',
      allowance: 6_150_00,
      spentToday: 100_00,
      left: 6_050_00,
    });
  });

  it('counts in last month’s budget, summary and analytics', async () => {
    const { transactions } = await withEntries();
    const budgets = buildBudgetsModel(
      {
        monthlyBudget: 20_000_00,
        categoryLimits: {},
        transactions,
        recurringBills: [],
        billPayments: [],
      },
      NOW,
    );
    expect(budgets.spentThisMonth).toBe(350_00);

    const november = monthAnalytics(transactions, '2026-11', NOW);
    expect(november).toMatchObject({
      spent: 1_000_00,
      income: 40_000_00,
      leftOver: 39_000_00,
    });
    expect(november.daily[29]).toMatchObject({ day: 30, net: 1_000_00 });

    const december = monthAnalytics(transactions, '2026-12', NOW);
    expect(december.spent).toBe(350_00);
    expect(december.daily[1]).toMatchObject({ day: 2, net: 250_00 });
  });
});
