import { migrate } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import { createCaptureRepository } from '../repositories/captureRepository';
import { insertAccount } from '../repositories/rows';
import { createTransactionRepository } from '../repositories/transactionRepository';
import { createNodeSqliteDatabase } from '../testing/nodeSqliteDatabase';

// Synthetic notifications only (see paymentNotification.test.ts).
const GPAY = 'com.google.android.apps.nbu.paisa.user';
const PHONEPE = 'com.phonepe.app';
const NOW = '2026-12-25T09:00:00Z';

const raw = (text: string, postedAt: string, packageName = GPAY) => ({
  packageName,
  title: 'Payment',
  text,
  postedAt,
});

async function setup() {
  const db: SqlDatabase = createNodeSqliteDatabase();
  await db.execute('PRAGMA foreign_keys = ON');
  await migrate(db);
  await insertAccount(db, {
    id: 'cash',
    name: 'Cash',
    kind: 'cash',
    currency: 'INR',
    balance: 1_000_00,
  });
  const getDb = async () => db;
  const captures = createCaptureRepository(getDb, () => NOW);
  const transactions = createTransactionRepository(getDb, () => NOW);
  const balance = async () =>
    Number(
      (await db.execute("SELECT balance_paise FROM accounts WHERE id = 'cash'"))
        .rows[0].balance_paise,
    );
  return { db, captures, transactions, balance };
}

describe('captureRepository', () => {
  it('stores confident spends as pending and drops everything else', async () => {
    const { captures } = await setup();
    const added = await captures.ingest([
      raw('₹20 paid to Test Corner Cafe', '2026-12-25T08:00:00Z'),
      raw('₹500 received from Test Friend', '2026-12-25T08:05:00Z'),
      raw('Payment of ₹50 to Test Cafe failed', '2026-12-25T08:06:00Z'),
      raw('₹99 paid to Test Shop', '2026-12-25T08:07:00Z', 'com.example.chat'),
    ]);

    expect(added).toBe(1);
    expect(await captures.listPending()).toEqual([
      {
        id: expect.any(String),
        sourceApp: 'Google Pay',
        amount: 20_00,
        payee: 'Test Corner Cafe',
        postedAt: '2026-12-25T08:00:00.000Z',
        possibleDuplicate: null,
      },
    ]);
  });

  it('never stores the raw notification text', async () => {
    const { db, captures } = await setup();
    await captures.ingest([
      raw('₹20 paid to Test Corner Cafe via UPI ref 12345', NOW),
    ]);
    const columns = (await db.execute('SELECT * FROM captured_spends')).rows[0];
    expect(Object.values(columns).join(' ')).not.toContain('via UPI ref');
  });

  it('drops only exact repeats; same amount moments apart is kept and flagged', async () => {
    const { captures } = await setup();
    await captures.ingest([
      raw('₹20 paid to Test Chai Stall', '2026-12-25T08:00:00Z'),
    ]);
    const again = await captures.ingest([
      raw('₹20 paid to Test Chai Stall', '2026-12-25T08:00:00Z'), // re-delivered
      raw('₹20 paid to Test Tea Corner', '2026-12-25T08:01:30Z'), // genuine 2nd chai
    ]);
    expect(again).toBe(1);
    const pending = await captures.listPending();
    expect(pending).toHaveLength(2);
    const [second, first] = pending; // newest first
    expect(second.possibleDuplicate).toEqual({ kind: 'capture', id: first.id });
  });

  it('keeps and flags the same amount from a different app at the same moment', async () => {
    const { captures } = await setup();
    await captures.ingest([
      raw('₹250 paid to Test Grocer', '2026-12-25T08:00:00Z'),
      raw('₹250 paid to Test Grocer', '2026-12-25T08:00:00Z', PHONEPE),
    ]);
    const pending = await captures.listPending();
    expect(pending).toHaveLength(2);
    expect(pending.every(p => p.possibleDuplicate?.kind === 'capture')).toBe(
      true,
    );
  });

  it('rejects notifications dated in the future', async () => {
    const { captures } = await setup();
    expect(
      await captures.ingest([
        raw('₹20 paid to Test Cafe', '2026-12-25T10:00:00Z'),
      ]),
    ).toBe(0);
  });

  it('flags a manually logged spend that may be the same payment', async () => {
    const { captures, transactions } = await setup();
    const manual = await transactions.addExpense({
      amount: 20_00,
      categoryId: 'food',
      accountId: 'cash',
      merchant: 'Chai',
      occurredAt: '2026-12-25T07:55:00Z',
    });
    await captures.ingest([
      raw('₹20 paid to Test Corner Cafe', '2026-12-25T08:00:00Z'),
    ]);
    const [pending] = await captures.listPending();
    expect(pending.possibleDuplicate).toEqual({
      kind: 'transaction',
      id: manual.id,
    });
  });

  it('pending captures do not change totals; confirming adds the spend and moves the balance', async () => {
    const { captures, transactions, balance } = await setup();
    await captures.ingest([
      raw('₹20 paid to Test Corner Cafe', '2026-12-25T08:00:00Z'),
    ]);
    expect(await transactions.listTransactions()).toEqual([]);
    expect(await balance()).toBe(1_000_00);

    const [pending] = await captures.listPending();
    await captures.confirm(pending.id, {
      categoryId: 'food',
      accountId: 'cash',
      merchant: 'Test Corner Cafe',
    });

    const [spend] = await transactions.listTransactions();
    expect(spend).toMatchObject({
      kind: 'expense',
      amount: 20_00,
      merchant: 'Test Corner Cafe',
      occurredAt: '2026-12-25T08:00:00.000Z', // paid time, not confirm time
    });
    expect(await balance()).toBe(980_00);
    expect(await captures.listPending()).toEqual([]);
    await expect(
      captures.confirm(pending.id, {
        categoryId: 'food',
        accountId: 'cash',
        merchant: 'x',
      }),
    ).rejects.toThrow('No pending capture');
  });

  it('never dates a confirmed spend after the moment it was confirmed', async () => {
    const { captures, transactions } = await setup();
    // Two minutes ahead of NOW: accepted (within the allowed clock skew).
    await captures.ingest([
      raw('₹20 paid to Test Corner Cafe', '2026-12-25T09:02:00Z'),
    ]);
    const [pending] = await captures.listPending();
    await captures.confirm(pending.id, {
      categoryId: 'food',
      accountId: 'cash',
      merchant: 'Test Corner Cafe',
    });
    const [spend] = await transactions.listTransactions();
    expect(spend.occurredAt).toBe('2026-12-25T09:00:00.000Z');
  });

  it('leaves the capture pending if confirming fails', async () => {
    const { captures, balance } = await setup();
    await captures.ingest([raw('₹20 paid to Test Corner Cafe', NOW)]);
    const [pending] = await captures.listPending();
    await expect(
      captures.confirm(pending.id, {
        categoryId: 'food',
        accountId: 'missing',
        merchant: 'x',
      }),
    ).rejects.toThrow('Unknown account');
    expect(await captures.listPending()).toHaveLength(1);
    expect(await balance()).toBe(1_000_00);
  });

  it('never flags a capture as a duplicate of a spend confirmed from another capture', async () => {
    const { captures } = await setup();
    await captures.ingest([
      raw('₹20 paid to Test Chai Stall', '2026-12-25T08:00:00Z'),
    ]);
    const [first] = await captures.listPending();
    await captures.confirm(first.id, {
      categoryId: 'food',
      accountId: 'cash',
      merchant: 'Chai',
    });
    // A second genuine ₹20, 10 minutes later: inside the manual-duplicate window
    // (15 min) but outside the near-capture window (2 min) → no flag at all.
    await captures.ingest([
      raw('₹20 paid to Test Tea Corner', '2026-12-25T08:10:00Z'),
    ]);
    const [second] = await captures.listPending();
    expect(second.possibleDuplicate).toBeNull();
  });

  it('clears payee text once a capture is confirmed or dismissed', async () => {
    const { db, captures } = await setup();
    await captures.ingest([
      raw('₹20 paid to Test Person One', '2026-12-25T08:00:00Z'),
      raw('₹30 paid to Test Person Two', '2026-12-25T08:10:00Z'),
    ]);
    const [second, first] = await captures.listPending();
    await captures.confirm(first.id, {
      categoryId: 'food',
      accountId: 'cash',
      merchant: 'Chai',
    });
    await captures.dismiss(second.id);
    const payees = (await db.execute('SELECT payee FROM captured_spends')).rows;
    expect(payees.map(r => r.payee)).toEqual([null, null]);
  });

  it('skips a malformed item without losing the rest of the batch', async () => {
    const { captures } = await setup();
    const added = await captures.ingest([
      null as unknown as ReturnType<typeof raw>,
      raw('₹20 paid to Test Cafe', '2026-12-25T08:00:00Z'),
    ]);
    expect(added).toBe(1);
  });

  it('counts pending captures only', async () => {
    const { captures } = await setup();
    expect(await captures.countPending()).toBe(0);
    await captures.ingest([
      raw('₹20 paid to Test Cafe One', '2026-12-25T08:00:00Z'),
      raw('₹30 paid to Test Cafe Two', '2026-12-25T08:10:00Z'),
    ]);
    const [first] = await captures.listPending();
    await captures.dismiss(first.id);
    expect(await captures.countPending()).toBe(1);
  });

  it('dismisses a capture for good', async () => {
    const { captures } = await setup();
    await captures.ingest([raw('₹20 paid to Test Corner Cafe', NOW)]);
    const [pending] = await captures.listPending();
    await captures.dismiss(pending.id);
    expect(await captures.listPending()).toEqual([]);
    // Re-delivery of the same notification is still recognised as a duplicate.
    expect(
      await captures.ingest([raw('₹20 paid to Test Corner Cafe', NOW)]),
    ).toBe(0);
    await expect(captures.dismiss(pending.id)).rejects.toThrow(
      'No pending capture',
    );
  });
});
