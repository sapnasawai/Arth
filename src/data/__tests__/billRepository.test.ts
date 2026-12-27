import { migrate } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import { createBillRepository } from '../repositories/billRepository';
import { insertAccount } from '../repositories/rows';
import { createTransactionRepository } from '../repositories/transactionRepository';
import { createNodeSqliteDatabase } from '../testing/nodeSqliteDatabase';

// 15 Dec 2026, 14:00 IST. Synthetic data only.
const NOW = '2026-12-15T08:30:00Z';
const RENT = {
  name: 'Test Rent',
  amount: 18_000_00,
  dueDay: 5,
  categoryId: 'rent' as const,
};

async function setup() {
  const db: SqlDatabase = createNodeSqliteDatabase();
  await db.execute('PRAGMA foreign_keys = ON');
  await migrate(db);
  await insertAccount(db, {
    id: 'bank',
    name: 'Savings',
    kind: 'bank',
    currency: 'INR',
    balance: 50_000_00,
  });
  const getDb = async () => db;
  const bills = createBillRepository(getDb, () => NOW);
  const transactions = createTransactionRepository(getDb, () => NOW);
  const balance = async () =>
    Number(
      (await db.execute("SELECT balance_paise FROM accounts WHERE id = 'bank'"))
        .rows[0].balance_paise,
    );
  return { db, bills, transactions, balance };
}

describe('billRepository', () => {
  it('adds, updates and deletes bills with validation', async () => {
    const { bills } = await setup();
    const bill = await bills.addBill({ ...RENT, name: '  Test Rent  ' });
    expect(bill.name).toBe('Test Rent');
    await bills.updateBill(bill.id, { ...RENT, amount: 19_000_00, dueDay: 31 });
    expect((await bills.getBillsData()).bills[0]).toMatchObject({
      amount: 19_000_00,
      dueDay: 31,
    });
    await bills.deleteBill(bill.id);
    expect((await bills.getBillsData()).bills).toEqual([]);
  });

  it.each([
    ['empty name', { ...RENT, name: '  ' }],
    ['zero amount', { ...RENT, amount: 0 }],
    ['day 0', { ...RENT, dueDay: 0 }],
    ['day 32', { ...RENT, dueDay: 32 }],
    ['unknown category', { ...RENT, categoryId: 'crypto' as never }],
  ])('rejects a bill with %s', async (_label, input) => {
    const { bills } = await setup();
    await expect(bills.addBill(input)).rejects.toThrow(RangeError);
  });

  it('marks paid with a new spend: one expense, balance moved, paid mark linked', async () => {
    const { bills, transactions, balance } = await setup();
    const bill = await bills.addBill(RENT);
    await bills.markPaidWithNewSpend(bill.id, {
      amount: 17_500_00,
      accountId: 'bank',
      month: '2026-12',
    });

    const [spend] = await transactions.listTransactions();
    expect(spend).toMatchObject({
      kind: 'expense',
      amount: 17_500_00,
      categoryId: 'rent',
      merchant: 'Test Rent',
    });
    expect(await balance()).toBe(32_500_00);
    expect((await bills.getBillsData()).payments).toEqual([
      {
        billId: bill.id,
        month: '2026-12',
        transactionId: spend.id,
        expected: 18_000_00,
        actual: 17_500_00,
      },
    ]);
    await expect(
      bills.markPaidWithNewSpend(bill.id, {
        amount: 100_00,
        accountId: 'bank',
        month: '2026-12',
      }),
    ).rejects.toThrow('already marked paid');
  });

  it('rolls back everything if marking paid fails', async () => {
    const { bills, transactions, balance } = await setup();
    const bill = await bills.addBill(RENT);
    await expect(
      bills.markPaidWithNewSpend(bill.id, {
        amount: 100_00,
        accountId: 'missing',
        month: '2026-12',
      }),
    ).rejects.toThrow();
    expect(await transactions.listTransactions()).toEqual([]);
    expect((await bills.getBillsData()).payments).toEqual([]);
    expect(await balance()).toBe(50_000_00);
  });

  it('links an already-logged spend from this month, never twice (O9)', async () => {
    const { bills, transactions } = await setup();
    const rent = await bills.addBill(RENT);
    const other = await bills.addBill({
      ...RENT,
      name: 'Test Parking',
      amount: 500_00,
    });
    const logged = await transactions.addExpense({
      amount: 18_000_00,
      categoryId: 'rent',
      accountId: 'bank',
      merchant: 'Rent',
      occurredAt: '2026-12-04T05:00:00Z',
    });
    expect((await bills.listLinkCandidates(rent.id)).map(t => t.id)).toEqual([
      logged.id,
    ]);
    await bills.markPaidWithExisting(rent.id, logged.id, '2026-12');
    expect(await bills.listLinkCandidates(other.id)).toEqual([]);
    await expect(
      bills.markPaidWithExisting(other.id, logged.id, '2026-12'),
    ).rejects.toThrow();
  });

  it('refuses a spend from before last month', async () => {
    const { bills, transactions } = await setup();
    const rent = await bills.addBill(RENT);
    const october = await transactions.addExpense({
      amount: 18_000_00,
      categoryId: 'rent',
      accountId: 'bank',
      merchant: 'Rent',
      occurredAt: '2026-10-31T17:00:00Z', // 31 Oct, 10:30 pm IST
    });
    await expect(
      bills.markPaidWithExisting(rent.id, october.id, '2026-12'),
    ).rejects.toThrow('Pick a spend from this month or last month');
  });

  it('unmarking keeps the spend; deleting the spend makes the bill unpaid again', async () => {
    const { bills, transactions } = await setup();
    const rent = await bills.addBill(RENT);
    await bills.markPaidWithNewSpend(rent.id, {
      amount: 18_000_00,
      accountId: 'bank',
      month: '2026-12',
    });
    await bills.unmarkPaid(rent.id);
    expect((await bills.getBillsData()).payments).toEqual([]);
    expect(await transactions.listTransactions()).toHaveLength(1);

    const [spend] = await transactions.listTransactions();
    await bills.markPaidWithExisting(rent.id, spend.id, '2026-12');
    await transactions.deleteExpense(spend.id);
    expect((await bills.getBillsData()).payments).toEqual([]);
  });

  it('keeps spends when a bill is deleted', async () => {
    const { bills, transactions } = await setup();
    const rent = await bills.addBill(RENT);
    await bills.markPaidWithNewSpend(rent.id, {
      amount: 18_000_00,
      accountId: 'bank',
      month: '2026-12',
    });
    await bills.deleteBill(rent.id);
    expect(await transactions.listTransactions()).toHaveLength(1);
    expect((await bills.getBillsData()).payments).toEqual([]);
  });

  it("marks last month's bill for a late payment, keeping this month's committed (O6)", async () => {
    const { bills } = await setup();
    const rent = await bills.addBill(RENT);
    await bills.markPaidWithNewSpend(rent.id, {
      amount: 18_000_00,
      accountId: 'bank',
      month: '2026-11',
    });
    expect((await bills.getBillsData()).payments).toEqual([
      expect.objectContaining({ month: '2026-11' }),
    ]);
    // December's bill can still be marked paid separately.
    await bills.markPaidWithNewSpend(rent.id, {
      amount: 18_000_00,
      accountId: 'bank',
      month: '2026-12',
    });
    expect((await bills.getBillsData()).payments).toHaveLength(2);
  });

  it('refuses months older than last month, or in the future', async () => {
    const { bills } = await setup();
    const rent = await bills.addBill(RENT);
    for (const month of ['2026-10', '2027-01']) {
      await expect(
        bills.markPaidWithNewSpend(rent.id, {
          amount: 100_00,
          accountId: 'bank',
          month,
        }),
      ).rejects.toThrow('Only this month or last month');
    }
  });

  it('marks the month the screen showed when the tap lands after IST midnight', async () => {
    const { db } = await setup();
    // Screen opened 31 Dec 23:59 IST showing December; tap lands 1 Jan 00:01 IST.
    const bills = createBillRepository(
      async () => db,
      () => '2026-12-31T18:31:00Z',
    );
    const rent = await bills.addBill(RENT);
    await bills.markPaidWithNewSpend(rent.id, {
      amount: 18_000_00,
      accountId: 'bank',
      month: '2026-12',
    });
    expect((await bills.getBillsData()).payments[0].month).toBe('2026-12');
  });

  it("offers spends from any category, the bill's own category first", async () => {
    const { bills, transactions } = await setup();
    const rent = await bills.addBill(RENT);
    const other = await transactions.addExpense({
      amount: 18_000_00,
      categoryId: 'bills',
      accountId: 'bank',
      merchant: 'Flat rent',
      occurredAt: '2026-12-03T05:00:00Z',
    });
    const same = await transactions.addExpense({
      amount: 500_00,
      categoryId: 'rent',
      accountId: 'bank',
      merchant: 'Rent top-up',
      occurredAt: '2026-12-02T05:00:00Z',
    });
    expect((await bills.listLinkCandidates(rent.id)).map(t => t.id)).toEqual([
      same.id,
      other.id,
    ]);
  });

  it('unlinks a spend moved to another month, so the bill is committed again', async () => {
    const { bills, transactions } = await setup();
    const rent = await bills.addBill(RENT);
    await bills.markPaidWithNewSpend(rent.id, {
      amount: 18_000_00,
      accountId: 'bank',
      month: '2026-12',
    });
    const [spend] = await transactions.listTransactions();
    await transactions.updateExpense(spend.id, {
      amount: 18_000_00,
      categoryId: 'rent',
      accountId: 'bank',
      merchant: 'Test Rent',
      occurredAt: '2026-11-28T05:00:00Z',
    });
    expect((await bills.getBillsData()).payments).toEqual([]);
  });
});
