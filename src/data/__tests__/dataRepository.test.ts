import { migrate } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import { seedDevDataIfEmpty } from '../dev/seedDevData';
import { createDataRepository } from '../repositories/dataRepository';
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
