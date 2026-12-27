import { migrate } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import {
  createAccountRepository,
  validateAccountName,
} from '../repositories/accountRepository';
import { createTransactionRepository } from '../repositories/transactionRepository';
import { createTransferRepository } from '../repositories/transferRepository';
import { createNodeSqliteDatabase } from '../testing/nodeSqliteDatabase';

async function setup() {
  const db: SqlDatabase = createNodeSqliteDatabase();
  await db.execute('PRAGMA foreign_keys = ON');
  await migrate(db);
  const getDb = async () => db;
  return {
    accounts: createAccountRepository(getDb),
    transactions: createTransactionRepository(
      getDb,
      () => '2026-12-15T08:30:00Z',
    ),
    transfers: createTransferRepository(getDb, () => '2026-12-15T08:30:00Z'),
  };
}

describe('validateAccountName', () => {
  it.each([
    'Test Savings',
    'Savings ••0000',
    'Card XXXX1234',
    'Wallet 2',
    'Joint a/c 12',
  ])('accepts %p', name => {
    expect(validateAccountName(`  ${name} `)).toBe(name);
  });

  it.each([
    ['empty', '  '],
    ['too long', 'x'.repeat(41)],
    ['account number', 'Savings 123456789012'],
    ['spaced card number', 'Card 4111 1111 1111 1111'],
    ['dashed number', 'Acc 1234-5678-90'],
    ['dotted number', 'Acc 1234.5678.9012'],
    ['slashed number', 'Acc 1234/5678/9012'],
    ['underscored number', 'Acc 1234_5678_9012'],
    ['comma-grouped number', 'Acc 1,234,567,890'],
    ['Devanagari digits', 'खाता १२३४५६७८९०'],
  ])('rejects %s', (_label, name) => {
    expect(() => validateAccountName(name)).toThrow(RangeError);
  });
});

describe('accountRepository', () => {
  it('adds, lists with usage, updates and deletes an unused account', async () => {
    const { accounts } = await setup();
    const card = await accounts.addAccount({
      name: 'Test Card',
      kind: 'credit_card',
      balance: 2_500_00,
    });
    expect(await accounts.listAccounts()).toEqual([
      { ...card, transactionCount: 0, transferCount: 0 },
    ]);
    await accounts.updateAccount(card.id, {
      name: 'Test Card ••0000',
      balance: 3_000_00,
    });
    expect((await accounts.listAccounts())[0]).toMatchObject({
      name: 'Test Card ••0000',
      balance: 3_000_00,
      kind: 'credit_card',
    });
    await accounts.deleteAccount(card.id);
    expect(await accounts.listAccounts()).toEqual([]);
  });

  it('refuses to delete an account with spends', async () => {
    const { accounts, transactions } = await setup();
    const cash = await accounts.addAccount({
      name: 'Cash',
      kind: 'cash',
      balance: 1_000_00,
    });
    await transactions.addExpense({
      amount: 20_00,
      categoryId: 'food',
      accountId: cash.id,
      merchant: 'Test Chai',
      occurredAt: '2026-12-15T08:00:00Z',
    });
    expect((await accounts.listAccounts())[0].transactionCount).toBe(1);
    await expect(accounts.deleteAccount(cash.id)).rejects.toThrow(
      'spends logged',
    );
    expect(await accounts.listAccounts()).toHaveLength(1);
  });

  it('refuses to delete either account of a transfer, until it is deleted', async () => {
    const { accounts, transfers } = await setup();
    const bank = await accounts.addAccount({
      name: 'Test Savings',
      kind: 'bank',
      balance: 1_000_00,
    });
    const cash = await accounts.addAccount({
      name: 'Cash',
      kind: 'cash',
      balance: 0,
    });
    const moved = await transfers.addTransfer({
      fromAccountId: bank.id,
      toAccountId: cash.id,
      amount: 500_00,
      occurredAt: '2026-12-15T08:00:00Z',
    });
    const listed = await accounts.listAccounts();
    expect(
      listed.map(a => [a.name, a.transactionCount, a.transferCount]),
    ).toEqual([
      ['Cash', 0, 1],
      ['Test Savings', 0, 1],
    ]);
    for (const id of [bank.id, cash.id]) {
      await expect(accounts.deleteAccount(id)).rejects.toThrow(
        'transfers logged',
      );
    }
    expect(await accounts.listAccounts()).toHaveLength(2);

    await transfers.deleteTransfer(moved.id);
    await accounts.deleteAccount(cash.id);
    expect((await accounts.listAccounts()).map(a => a.name)).toEqual([
      'Test Savings',
    ]);
  });

  it.each([-1, 10.5, 1_00_00_000_01])(
    'rejects the balance %p',
    async balance => {
      const { accounts } = await setup();
      await expect(
        accounts.addAccount({ name: 'Test', kind: 'bank', balance }),
      ).rejects.toThrow();
    },
  );

  it('lets a card carry a credit (negative amount owed) and keep it when renamed', async () => {
    const { accounts } = await setup();
    const card = await accounts.addAccount({
      name: 'Test Card',
      kind: 'credit_card',
      balance: -500_00,
    });
    await accounts.updateAccount(card.id, {
      name: 'Test Card ••0000',
      balance: -500_00,
    });
    expect((await accounts.listAccounts())[0]).toMatchObject({
      name: 'Test Card ••0000',
      balance: -500_00,
    });
    await expect(
      accounts.addAccount({
        name: 'Big credit',
        kind: 'credit_card',
        balance: -1_00_00_000_01,
      }),
    ).rejects.toThrow('−₹1 crore');
  });

  it('still refuses a negative balance for a bank, cash or wallet account', async () => {
    const { accounts } = await setup();
    const bank = await accounts.addAccount({
      name: 'Test Savings',
      kind: 'bank',
      balance: 0,
    });
    await expect(
      accounts.updateAccount(bank.id, { name: 'Test Savings', balance: -1 }),
    ).rejects.toThrow('between ₹0 and ₹1 crore');
    await expect(
      accounts.updateAccount('missing', { name: 'X', balance: 0 }),
    ).rejects.toThrow('No account with that id');
  });

  it('rejects an unknown account type', async () => {
    const { accounts } = await setup();
    await expect(
      accounts.addAccount({
        name: 'Test',
        kind: 'crypto' as never,
        balance: 0,
      }),
    ).rejects.toThrow('Unknown account type');
  });
});
