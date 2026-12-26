import * as Keychain from 'react-native-keychain';
import { buildMockDashboardData } from '../../features/dashboard/mocks/mockDashboardData';
import { migrate, MIGRATIONS } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import { seedDevDataIfEmpty } from '../dev/seedDevData';
import { createLocalDashboardRepository } from '../repositories/localDashboardRepository';
import {
  insertAccount,
  insertTransaction,
  rowToTransaction,
} from '../repositories/rows';
import { getOrCreateDatabaseKey } from '../security/databaseKey';
import { createNodeSqliteDatabase } from '../testing/nodeSqliteDatabase';

const NOW = '2026-12-12T08:30:00Z';

async function freshDb(): Promise<SqlDatabase> {
  const db = createNodeSqliteDatabase();
  await db.execute('PRAGMA foreign_keys = ON');
  await migrate(db);
  return db;
}

describe('migrate', () => {
  it('creates the schema once and is safe to run again', async () => {
    const db = await freshDb();
    expect(await migrate(db)).toBe(MIGRATIONS.length);
    const { rows } = await db.execute('PRAGMA user_version');
    expect(Number(rows[0].user_version)).toBe(MIGRATIONS.length);
  });
});

describe('database constraints', () => {
  const account = {
    id: 'a',
    name: 'Test',
    kind: 'bank' as const,
    currency: 'INR' as const,
    balance: 0,
  };
  const expense = {
    id: 't',
    accountId: 'a',
    currency: 'INR' as const,
    kind: 'expense' as const,
    amount: 2_000,
    categoryId: 'food' as const,
    merchant: 'Test Merchant',
    occurredAt: NOW,
  };

  it('accepts a valid expense', async () => {
    const db = await freshDb();
    await insertAccount(db, account);
    await insertTransaction(db, expense, NOW);
    const { rows } = await db.execute('SELECT * FROM transactions');
    expect(rowToTransaction(rows[0])).toEqual(expense);
  });

  it.each([
    ['a zero amount', { amount: 0 }],
    ['a fractional amount', { amount: 10.5 }],
    ['an unknown account', { accountId: 'missing' }],
  ])('rejects %s', async (_label, override) => {
    const db = await freshDb();
    await insertAccount(db, account);
    await expect(
      insertTransaction(db, { ...expense, ...override }, NOW),
    ).rejects.toThrow();
  });

  it('rejects an expense without a category at the SQL level', async () => {
    const db = await freshDb();
    await insertAccount(db, account);
    await expect(
      db.execute(
        `INSERT INTO transactions (id, account_id, kind, amount_paise, currency, merchant, occurred_at, created_at)
         VALUES ('x', 'a', 'expense', 100, 'INR', 'Test', ?, ?)`,
        [NOW, NOW],
      ),
    ).rejects.toThrow();
  });
});

describe('rowToTransaction', () => {
  it('rejects rows that would break the domain types', () => {
    const row = {
      id: 't',
      account_id: 'a',
      kind: 'expense',
      amount_paise: 100,
      currency: 'INR',
      category_id: 'not-a-category',
      merchant: 'Test',
      occurred_at: NOW,
    };
    expect(() => rowToTransaction(row)).toThrow(RangeError);
    expect(() =>
      rowToTransaction({ ...row, category_id: 'food', amount_paise: -5 }),
    ).toThrow();
    expect(() =>
      rowToTransaction({ ...row, category_id: 'food', occurred_at: 'soon' }),
    ).toThrow();
  });
});

describe('dev seed + local dashboard repository', () => {
  it('seeds an empty database once and reads it back unchanged', async () => {
    const db = await freshDb();
    expect(await seedDevDataIfEmpty(db, NOW)).toBe(true);
    expect(await seedDevDataIfEmpty(db, NOW)).toBe(false);

    const data = await createLocalDashboardRepository(
      async () => db,
    ).getDashboardData();
    const expected = buildMockDashboardData(NOW);
    const byId = <T extends { id: string }>(items: T[]) =>
      [...items].sort((a, b) => a.id.localeCompare(b.id));

    expect(byId(data.accounts)).toEqual(byId(expected.accounts));
    expect(byId(data.transactions)).toEqual(byId(expected.transactions));
    expect(byId(data.recurringBills)).toEqual(byId(expected.recurringBills));
    expect(data.monthlyBudget).toBe(expected.monthlyBudget);
  });

  it('reports a ₹0 budget when none has been set', async () => {
    const db = await freshDb();
    const data = await createLocalDashboardRepository(
      async () => db,
    ).getDashboardData();
    expect(data).toEqual({
      accounts: [],
      transactions: [],
      recurringBills: [],
      billPayments: [],
      monthlyBudget: 0,
    });
  });
});

describe('getOrCreateDatabaseKey', () => {
  it('creates a 256-bit key once, stored for this device only', async () => {
    const first = await getOrCreateDatabaseKey();
    const second = await getOrCreateDatabaseKey();

    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(second).toBe(first);
    expect(Keychain.setGenericPassword).toHaveBeenCalledTimes(1);
    expect(Keychain.setGenericPassword).toHaveBeenCalledWith('arth', first, {
      service: 'in.arthapp.app.database-key',
      accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  });
});
