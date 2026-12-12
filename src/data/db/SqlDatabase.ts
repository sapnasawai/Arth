/**
 * The subset of op-sqlite's DB that our code uses. Depending on this instead of
 * op-sqlite directly lets tests run the same SQL against Node's built-in SQLite.
 */
export type SqlValue = string | number | null;

/** Rows are external data: `unknown` forces validation before use (see rows.ts). */
export type SqlRow = Record<string, unknown>;

export interface SqlResult {
  rows: SqlRow[];
  rowsAffected: number;
}

export interface SqlExecutor {
  execute(query: string, params?: SqlValue[]): Promise<SqlResult>;
}

export interface SqlDatabase extends SqlExecutor {
  /** Runs `fn` atomically: every statement commits, or none do. */
  transaction(fn: (tx: SqlExecutor) => Promise<void>): Promise<void>;
}
