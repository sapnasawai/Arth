import { migrate } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import { insertAccount } from '../repositories/rows';
import { createTransactionRepository } from '../repositories/transactionRepository';
import { newId } from '../security/random';
import { createNodeSqliteDatabase } from '../testing/nodeSqliteDatabase';

const NOW = '2026-12-12T08:30:00Z';

async function setup() {
  const db: SqlDatabase = createNodeSqliteDatabase();
  await db.execute('PRAGMA foreign_keys = ON');
  await migrate(db);
  const repo = createTransactionRepository(
    async () => db,
    () => NOW,
  );
  const balanceOf = async (id: string) =>
    Number(
      (
        await db.execute('SELECT balance_paise FROM accounts WHERE id = ?', [
          id,
        ])
      ).rows[0].balance_paise,
    );
  return { db, repo, balanceOf };
}

const expense = (accountId: string) => ({
  amount: 20_00,
  categoryId: 'food' as const,
  accountId,
  merchant: '  Chai  ',
  occurredAt: NOW,
});

describe('transactionRepository', () => {
  it('creates a Cash account for a brand-new user', async () => {
    const { repo } = await setup();
    const defaults = await repo.getQuickAddDefaults();
    expect(defaults.accounts).toHaveLength(1);
    expect(defaults.accounts[0]).toMatchObject({
      name: 'Cash',
      kind: 'cash',
      balance: 0,
    });
    expect(defaults.accountId).toBe(defaults.accounts[0].id);
    expect(defaults.categoryId).toBeNull();
    // Asking again doesn't create a second one.
    expect((await repo.getQuickAddDefaults()).accounts).toHaveLength(1);
  });

  it('saves an expense and lowers the account balance atomically', async () => {
    const { db, repo, balanceOf } = await setup();
    await insertAccount(db, {
      id: 'cash',
      name: 'Cash',
      kind: 'cash',
      currency: 'INR',
      balance: 500_00,
    });

    const saved = await repo.addExpense(expense('cash'));

    expect(saved).toMatchObject({
      kind: 'expense',
      amount: 20_00,
      merchant: 'Chai',
    });
    expect(saved.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(await balanceOf('cash')).toBe(480_00);
  });

  it('raises a credit card balance, since it is an amount owed', async () => {
    const { db, repo, balanceOf } = await setup();
    await insertAccount(db, {
      id: 'card',
      name: 'Card',
      kind: 'credit_card',
      currency: 'INR',
      balance: 1_000_00,
    });
    await repo.addExpense(expense('card'));
    expect(await balanceOf('card')).toBe(1_020_00);
  });

  it('remembers the last-used category and account', async () => {
    const { db, repo } = await setup();
    await insertAccount(db, {
      id: 'bank',
      name: 'Bank',
      kind: 'bank',
      currency: 'INR',
      balance: 0,
    });
    await insertAccount(db, {
      id: 'cash',
      name: 'Cash',
      kind: 'cash',
      currency: 'INR',
      balance: 0,
    });
    await repo.addExpense({ ...expense('cash'), categoryId: 'transport' });

    expect(await repo.getQuickAddDefaults()).toMatchObject({
      categoryId: 'transport',
      accountId: 'cash',
    });
  });

  it('rejects invalid expenses and leaves nothing half-written', async () => {
    const { db, repo, balanceOf } = await setup();
    await insertAccount(db, {
      id: 'cash',
      name: 'Cash',
      kind: 'cash',
      currency: 'INR',
      balance: 100_00,
    });

    await expect(
      repo.addExpense({ ...expense('cash'), amount: 0 }),
    ).rejects.toThrow();
    await expect(
      repo.addExpense({ ...expense('cash'), merchant: '   ' }),
    ).rejects.toThrow();
    await expect(repo.addExpense(expense('missing'))).rejects.toThrow(
      'Unknown account',
    );

    const { rows } = await db.execute('SELECT COUNT(*) AS n FROM transactions');
    expect(Number(rows[0].n)).toBe(0);
    expect(await balanceOf('cash')).toBe(100_00);
  });
});

describe('listTransactions', () => {
  it('returns saved transactions newest first, validated', async () => {
    const { db, repo } = await setup();
    await insertAccount(db, {
      id: 'cash',
      name: 'Cash',
      kind: 'cash',
      currency: 'INR',
      balance: 0,
    });
    await repo.addExpense({
      ...expense('cash'),
      occurredAt: '2026-12-10T08:00:00Z',
    });
    await repo.addExpense({
      ...expense('cash'),
      merchant: 'Lunch',
      occurredAt: NOW,
    });

    const list = await repo.listTransactions();
    expect(
      list.map(t => (t.kind === 'income' ? t.source : t.merchant)),
    ).toEqual(['Lunch', 'Chai']);
  });
});

describe('newId', () => {
  it('produces unique v4 UUIDs', () => {
    const ids = new Set(Array.from({ length: 1000 }, newId));
    expect(ids.size).toBe(1000);
  });
});
