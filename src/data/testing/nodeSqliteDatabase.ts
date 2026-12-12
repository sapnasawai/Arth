/* eslint-env node */
import type { SqlDatabase, SqlResult, SqlValue } from '../db/SqlDatabase';

// TEST-ONLY. Runs our SQL against Node's built-in SQLite (node:sqlite), so
// migrations, constraints and queries are tested for real in Jest without a
// device. Never imported by app code.

interface NodeStatement {
  all(...params: SqlValue[]): Record<string, unknown>[];
  run(...params: SqlValue[]): { changes: number | bigint };
  readonly reader?: boolean;
  columns(): unknown[];
}
interface NodeDatabaseSync {
  prepare(sql: string): NodeStatement;
  exec(sql: string): void;
}

export function createNodeSqliteDatabase(): SqlDatabase {
  const { DatabaseSync } = require('node:sqlite') as {
    DatabaseSync: new (path: string) => NodeDatabaseSync;
  };
  const native = new DatabaseSync(':memory:');

  const execute = async (
    query: string,
    params: SqlValue[] = [],
  ): Promise<SqlResult> => {
    const statement = native.prepare(query);
    // Statements that return columns (SELECT, PRAGMA reads) use all(); others run().
    if (statement.columns().length > 0) {
      return { rows: statement.all(...params), rowsAffected: 0 };
    }
    const { changes } = statement.run(...params);
    return { rows: [], rowsAffected: Number(changes) };
  };

  return {
    execute,
    async transaction(fn) {
      native.exec('BEGIN');
      try {
        await fn({ execute });
        native.exec('COMMIT');
      } catch (error) {
        native.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
