import { open } from '@op-engineering/op-sqlite';
import { seedDevDataIfEmpty } from '../dev/seedDevData';
import { getOrCreateDatabaseKey } from '../security/databaseKey';
import { migrate } from './migrations';
import type { SqlDatabase } from './SqlDatabase';

let pending: Promise<SqlDatabase> | null = null;

async function openAndPrepare(): Promise<SqlDatabase> {
  const encryptionKey = await getOrCreateDatabaseKey();
  // SQLCipher (enabled in package.json → "op-sqlite") encrypts the whole file.
  const db: SqlDatabase = open({ name: 'arth.db', encryptionKey });
  // SQLite enforces REFERENCES only when this is on, per connection.
  await db.execute('PRAGMA foreign_keys = ON');
  await migrate(db);
  if (__DEV__) {
    await seedDevDataIfEmpty(db, new Date().toISOString());
  }
  return db;
}

/**
 * The app's single database connection, opened on first use. A failed open
 * is not cached, so a retry (e.g. the dashboard's "Try again") opens afresh.
 */
export function getAppDatabase(): Promise<SqlDatabase> {
  if (!pending) {
    pending = openAndPrepare().catch(error => {
      pending = null;
      throw error;
    });
  }
  return pending;
}
