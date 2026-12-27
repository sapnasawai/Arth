import { transactionsToCsv } from '../../core/exportCsv';
import type { SqlDatabase } from '../db/SqlDatabase';
import { rowToAccount, rowToTransaction } from './rows';
import { readTransferListItems } from './transferRepository';

export interface DataRepository {
  /** Every transaction and transfer as CSV text, for the user to share or save. */
  exportTransactionsCsv(
    categoryName: Parameters<typeof transactionsToCsv>[2],
  ): Promise<string>;
  /** Permanently deletes everything the user entered. The schema stays. */
  deleteAllData(): Promise<void>;
}

/**
 * Children before parents, so foreign keys hold at every step. Tables added
 * by later migrations that aren't listed here are deleted afterwards.
 */
const DELETE_ORDER = [
  'bill_payments',
  'captured_spends',
  'transactions',
  'transfers',
  'category_budgets',
  'recurring_bills',
  'accounts',
  'settings',
];

export function createDataRepository(
  getDb: () => Promise<SqlDatabase>,
): DataRepository {
  return {
    async exportTransactionsCsv(categoryName) {
      const db = await getDb();
      const [transactions, accounts, transfers] = await Promise.all([
        db.execute('SELECT * FROM transactions ORDER BY occurred_at'),
        db.execute('SELECT * FROM accounts'),
        readTransferListItems(db, 'ASC'),
      ]);
      return transactionsToCsv(
        transactions.rows.map(rowToTransaction),
        accounts.rows.map(rowToAccount),
        categoryName,
        transfers,
      );
    },

    async deleteAllData() {
      const db = await getDb();
      const existing = (
        await db.execute(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
        )
      ).rows.map(r => String(r.name));
      const ordered = [
        ...DELETE_ORDER.filter(t => existing.includes(t)),
        ...existing.filter(t => !DELETE_ORDER.includes(t)),
      ];
      await db.transaction(async sql => {
        for (const table of ordered) {
          // Table names come from sqlite_master, not from input.
          await sql.execute(`DELETE FROM "${table.replace(/"/g, '""')}"`);
        }
      });
      // Rebuilds the file so deleted rows don't linger in free pages.
      await db.execute('VACUUM');
    },
  };
}
