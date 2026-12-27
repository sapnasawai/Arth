import { migrate } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import { seedDevDataIfEmpty } from '../dev/seedDevData';
import { createDataRepository } from '../repositories/dataRepository';
import { createTransferRepository } from '../repositories/transferRepository';
import { createNodeSqliteDatabase } from '../testing/nodeSqliteDatabase';

const NOW = '2026-12-15T08:30:00Z';

async function setup() {
  const db: SqlDatabase = createNodeSqliteDatabase();
  await db.execute('PRAGMA foreign_keys = ON');
  await migrate(db);
  await seedDevDataIfEmpty(db, NOW);
  return { db, data: createDataRepository(async () => db) };
}

const count = async (db: SqlDatabase, table: string) =>
  Number((await db.execute(`SELECT COUNT(*) AS n FROM ${table}`)).rows[0].n);

describe('dataRepository', () => {
  it('exports every transaction as CSV', async () => {
    const { db, data } = await setup();
    const csv = await data.exportTransactionsCsv(id => `cat:${id}`);
    const lines = csv.trimEnd().split('\r\n');
    expect(lines[0]).toBe(
      'Date (IST),Type,Amount (INR),Category,Description,Account',
    );
    expect(lines).toHaveLength((await count(db, 'transactions')) + 1);
    expect(csv).toContain('income');
  });

  it('exports transfers as "transfer" rows with from → to, guarding against CSV injection', async () => {
    const { db, data } = await setup();
    // An account name a spreadsheet could run as a formula (synthetic).
    await db.execute(
      "UPDATE accounts SET name = '=Test Cash' WHERE id = 'acc-cash'",
    );
    await createTransferRepository(async () => db).addTransfer({
      fromAccountId: 'acc-cash',
      toAccountId: 'acc-savings',
      amount: 1_234_50,
      occurredAt: '2026-12-15T06:00:00Z',
      note: '+deposit',
    });
    const lines = (await data.exportTransactionsCsv(id => `cat:${id}`))
      .trimEnd()
      .split('\r\n');
    expect(lines).toHaveLength((await count(db, 'transactions')) + 2);
    expect(lines.filter(l => l.includes(',transfer,'))).toEqual([
      "2026-12-15,transfer,1234.50,,'+deposit,'=Test Cash → Savings ••0000",
    ]);
  });

  it('deletes transfers too, before the accounts they point at', async () => {
    const { db, data } = await setup();
    await createTransferRepository(async () => db).addTransfer({
      fromAccountId: 'acc-savings',
      toAccountId: 'acc-card',
      amount: 500_00,
      occurredAt: '2026-12-15T06:00:00Z',
    });
    expect(await count(db, 'transfers')).toBe(1);
    // Foreign keys are on: deleting accounts first would fail.
    await data.deleteAllData();
    expect(await count(db, 'transfers')).toBe(0);
    expect(await count(db, 'accounts')).toBe(0);
  });

  it('deletes everything, keeping the schema so the app still works', async () => {
    const { db, data } = await setup();
    expect(await count(db, 'transactions')).toBeGreaterThan(0);
    await data.deleteAllData();
    for (const table of [
      'transactions',
      'accounts',
      'recurring_bills',
      'settings',
      'captured_spends',
    ]) {
      expect(await count(db, table)).toBe(0);
    }
    // Still usable: the schema and migrations are intact.
    expect(
      Number((await db.execute('PRAGMA user_version')).rows[0].user_version),
    ).toBeGreaterThan(0);
  });
});
