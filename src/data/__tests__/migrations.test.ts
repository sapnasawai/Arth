import { MIGRATIONS, migrate } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import { createAccountRepository } from '../repositories/accountRepository';
import { createDataRepository } from '../repositories/dataRepository';
import { createTransferRepository } from '../repositories/transferRepository';
import { createNodeSqliteDatabase } from '../testing/nodeSqliteDatabase';

const NOW = '2026-12-15T08:30:00Z';

const count = async (db: SqlDatabase, table: string) =>
  Number((await db.execute(`SELECT COUNT(*) AS n FROM ${table}`)).rows[0].n);

/** A database as an app at schema v5 (before transfers) left it, with data. */
async function v5DatabaseWithData(): Promise<SqlDatabase> {
  const db = createNodeSqliteDatabase();
  await db.execute('PRAGMA foreign_keys = ON');
  for (const statement of MIGRATIONS.slice(0, 5).flat()) {
    await db.execute(statement);
  }
  await db.execute('PRAGMA user_version = 5');
  // Synthetic rows.
  await db.execute(
    `INSERT INTO accounts (id, name, kind, currency, balance_paise) VALUES
      ('bank', 'Test Savings', 'bank', 'INR', 5000000),
      ('cash', 'Cash', 'cash', 'INR', 100000),
      ('spare', 'Test Wallet', 'wallet', 'INR', 0)`,
  );
  await db.execute(
    `INSERT INTO transactions (id, account_id, kind, amount_paise, currency, category_id, merchant, occurred_at, created_at)
     VALUES ('t1', 'cash', 'expense', 2000, 'INR', 'food', 'Test Chai', ?, ?)`,
    [NOW, NOW],
  );
  return db;
}

describe('migration 6 (transfers) on an existing v5 database', () => {
  it('upgrades to v6 and keeps every existing row', async () => {
    const db = await v5DatabaseWithData();
    expect(await migrate(db)).toBe(6);
    expect(
      Number((await db.execute('PRAGMA user_version')).rows[0].user_version),
    ).toBe(6);
    expect(await count(db, 'accounts')).toBe(3);
    expect(await count(db, 'transactions')).toBe(1);
    expect(await count(db, 'transfers')).toBe(0);
    // Running again is a no-op.
    expect(await migrate(db)).toBe(6);
  });

  it('then records transfers, blocks deleting a used account, and delete-all empties both', async () => {
    const db = await v5DatabaseWithData();
    await migrate(db);
    const getDb = async () => db;
    await createTransferRepository(getDb, () => NOW).addTransfer({
      fromAccountId: 'bank',
      toAccountId: 'cash',
      amount: 2_000_00,
      occurredAt: NOW,
    });

    // The foreign key itself refuses, even bypassing the repository.
    await expect(
      db.execute("DELETE FROM accounts WHERE id = 'bank'"),
    ).rejects.toThrow();
    await expect(
      createAccountRepository(getDb).deleteAccount('bank'),
    ).rejects.toThrow('transfers logged');
    // An unused account still can be deleted.
    await createAccountRepository(getDb).deleteAccount('spare');

    await createDataRepository(getDb).deleteAllData();
    expect(await count(db, 'transfers')).toBe(0);
    expect(await count(db, 'transactions')).toBe(0);
    expect(await count(db, 'accounts')).toBe(0);
  });
});
