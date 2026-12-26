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

describe('updateExpense / deleteExpense', () => {
  async function withSpend() {
    const ctx = await setup();
    await insertAccount(ctx.db, {
      id: 'cash',
      name: 'Cash',
      kind: 'cash',
      currency: 'INR',
      balance: 500_00,
    });
    await insertAccount(ctx.db, {
      id: 'card',
      name: 'Card',
      kind: 'credit_card',
      currency: 'INR',
      balance: 1_000_00,
    });
    const saved = await ctx.repo.addExpense(expense('cash')); // cash 500 → 480
    return { ...ctx, saved };
  }

  it('changes the amount and moves the balance by the difference', async () => {
    const { repo, balanceOf, saved } = await withSpend();
    const updated = await repo.updateExpense(saved.id, {
      ...expense('cash'),
      amount: 50_00,
      merchant: 'Lunch',
    });

    expect(updated).toMatchObject({
      id: saved.id,
      amount: 50_00,
      merchant: 'Lunch',
    });
    expect(await balanceOf('cash')).toBe(450_00);
    const [listed] = await repo.listTransactions();
    expect(listed).toEqual(updated);
  });

  it('moves a spend from cash to a card: cash refunded, card owed more', async () => {
    const { repo, balanceOf, saved } = await withSpend();
    await repo.updateExpense(saved.id, expense('card'));
    expect(await balanceOf('cash')).toBe(500_00);
    expect(await balanceOf('card')).toBe(1_020_00);
  });

  it('deletes a spend and gives the amount back', async () => {
    const { repo, balanceOf, saved } = await withSpend();
    await repo.deleteExpense(saved.id);
    expect(await repo.listTransactions()).toEqual([]);
    expect(await balanceOf('cash')).toBe(500_00);
  });

  it('leaves everything unchanged when an edit is invalid', async () => {
    const { repo, balanceOf, saved } = await withSpend();
    await expect(
      repo.updateExpense(saved.id, { ...expense('missing') }),
    ).rejects.toThrow('Unknown account');
    await expect(
      repo.updateExpense(saved.id, { ...expense('cash'), amount: 0 }),
    ).rejects.toThrow();
    await expect(repo.deleteExpense('nope')).rejects.toThrow(
      'Unknown transaction',
    );

    expect(await balanceOf('cash')).toBe(480_00);
    expect((await repo.listTransactions())[0]).toEqual(saved);
  });

  it('refuses to edit or delete income', async () => {
    const { db, repo } = await withSpend();
    await db.execute(
      `INSERT INTO transactions (id, account_id, kind, amount_paise, currency, source, occurred_at, created_at)
       VALUES ('inc', 'cash', 'income', 100, 'INR', 'Test Employer', ?, ?)`,
      [NOW, NOW],
    );
    await expect(repo.deleteExpense('inc')).rejects.toThrow('Only expenses');
    await expect(repo.updateExpense('inc', expense('cash'))).rejects.toThrow(
      'Only expenses',
    );
  });
});

describe('income', () => {
  async function withAccounts() {
    const ctx = await setup();
    await insertAccount(ctx.db, {
      id: 'bank',
      name: 'Savings',
      kind: 'bank',
      currency: 'INR',
      balance: 1_000_00,
    });
    await insertAccount(ctx.db, {
      id: 'cash',
      name: 'Cash',
      kind: 'cash',
      currency: 'INR',
      balance: 0,
    });
    await insertAccount(ctx.db, {
      id: 'card',
      name: 'Card',
      kind: 'credit_card',
      currency: 'INR',
      balance: 2_000_00,
    });
    return ctx;
  }
  const salary = (accountId = 'bank') => ({
    amount: 50_000_00,
    accountId,
    source: '  Test Employer  ',
    occurredAt: NOW,
  });
  const count = async (db: SqlDatabase) =>
    Number(
      (await db.execute('SELECT COUNT(*) AS n FROM transactions')).rows[0].n,
    );

  it('records income with a trimmed source and raises the balance atomically', async () => {
    const { repo, balanceOf } = await withAccounts();
    const saved = await repo.addIncome(salary());

    expect(saved).toMatchObject({
      kind: 'income',
      amount: 50_000_00,
      source: 'Test Employer',
      accountId: 'bank',
    });
    expect(await balanceOf('bank')).toBe(51_000_00); // ₹1,000 + ₹50,000
    expect(await repo.listTransactions()).toEqual([saved]);
  });

  it('handles ₹1 crore and 1 paisa exactly', async () => {
    const { repo, balanceOf } = await withAccounts();
    await repo.addIncome({ ...salary('cash'), amount: 1_00_00_000_00 });
    await repo.addIncome({ ...salary('cash'), amount: 1 });
    expect(await balanceOf('cash')).toBe(1_00_00_000_01);
  });

  it('rejects invalid income and leaves nothing half-written', async () => {
    const { db, repo, balanceOf } = await withAccounts();
    await expect(repo.addIncome({ ...salary(), amount: 0 })).rejects.toThrow();
    await expect(repo.addIncome({ ...salary(), amount: -5 })).rejects.toThrow();
    await expect(
      repo.addIncome({ ...salary(), amount: 1.5 }),
    ).rejects.toThrow();
    await expect(
      repo.addIncome({ ...salary(), source: '  ' }),
    ).rejects.toThrow();
    await expect(
      repo.addIncome({ ...salary(), source: 'From 123456789012' }),
    ).rejects.toThrow('not an account or card number');
    await expect(repo.addIncome(salary('missing'))).rejects.toThrow(
      'Unknown account',
    );
    await expect(repo.addIncome(salary('card'))).rejects.toThrow(
      'bank, cash or wallet',
    );

    expect(await count(db)).toBe(0);
    expect(await balanceOf('bank')).toBe(1_000_00);
    expect(await balanceOf('card')).toBe(2_000_00);
  });

  it('edits income, moving balances between accounts', async () => {
    const { repo, balanceOf } = await withAccounts();
    const saved = await repo.addIncome(salary());
    const updated = await repo.updateIncome(saved.id, {
      ...salary('cash'),
      amount: 52_000_00,
      source: 'Test Employer bonus',
    });

    expect(updated).toMatchObject({
      id: saved.id,
      amount: 52_000_00,
      accountId: 'cash',
      source: 'Test Employer bonus',
    });
    expect(await balanceOf('bank')).toBe(1_000_00);
    expect(await balanceOf('cash')).toBe(52_000_00);
    expect((await repo.listTransactions())[0]).toEqual(updated);
  });

  it('leaves income unchanged when an edit is invalid', async () => {
    const { repo, balanceOf } = await withAccounts();
    const saved = await repo.addIncome(salary());
    await expect(repo.updateIncome(saved.id, salary('card'))).rejects.toThrow();
    await expect(
      repo.updateIncome(saved.id, { ...salary(), source: '' }),
    ).rejects.toThrow();
    expect(await balanceOf('bank')).toBe(51_000_00);
    expect((await repo.listTransactions())[0]).toEqual(saved);
  });

  it('deletes income and takes the amount back off the account', async () => {
    const { db, repo, balanceOf } = await withAccounts();
    const saved = await repo.addIncome(salary());
    await repo.deleteIncome(saved.id);
    expect(await count(db)).toBe(0);
    expect(await balanceOf('bank')).toBe(1_000_00);
  });

  it('keeps income and spend operations apart', async () => {
    const { repo } = await withAccounts();
    const income = await repo.addIncome(salary());
    const spend = await repo.addExpense(expense('cash'));
    await expect(repo.deleteIncome(spend.id)).rejects.toThrow('Only income');
    await expect(repo.updateIncome(spend.id, salary())).rejects.toThrow(
      'Only income',
    );
    await expect(repo.deleteExpense(income.id)).rejects.toThrow(
      'Only expenses',
    );
    await expect(repo.deleteIncome('nope')).rejects.toThrow(
      'Unknown transaction',
    );
  });

  it('getEditable returns spends and income but not refunds', async () => {
    const { db, repo } = await withAccounts();
    const income = await repo.addIncome(salary());
    const spend = await repo.addExpense(expense('cash'));
    await db.execute(
      `INSERT INTO transactions (id, account_id, kind, amount_paise, currency, category_id, merchant, occurred_at, created_at)
       VALUES ('ref', 'cash', 'refund', 100, 'INR', 'food', 'Test Shop', ?, ?)`,
      [NOW, NOW],
    );
    expect(await repo.getEditable(income.id)).toEqual(income);
    expect(await repo.getEditable(spend.id)).toEqual(spend);
    await expect(repo.getEditable('ref')).rejects.toThrow('Refunds');
    await expect(repo.getEditable('nope')).rejects.toThrow(
      'Unknown transaction',
    );
  });
});
