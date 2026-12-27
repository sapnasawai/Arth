import type { SqlDatabase } from './SqlDatabase';

/**
 * Schema changes, in order. Never edit a migration that has shipped — append a
 * new one. SQLite's built-in `user_version` records how many have run.
 *
 * Constraints repeat the domain rules (integer paise > 0, valid kinds) so bad
 * data is rejected by the database itself, not only by TypeScript.
 */
export const MIGRATIONS: readonly string[][] = [
  [
    `CREATE TABLE accounts (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('bank', 'cash', 'wallet', 'credit_card')),
      currency TEXT NOT NULL CHECK (currency = 'INR'),
      balance_paise INTEGER NOT NULL CHECK (typeof(balance_paise) = 'integer')
    )`,
    `CREATE TABLE transactions (
      id TEXT PRIMARY KEY NOT NULL,
      account_id TEXT NOT NULL REFERENCES accounts (id),
      kind TEXT NOT NULL CHECK (kind IN ('expense', 'refund', 'income')),
      amount_paise INTEGER NOT NULL
        CHECK (typeof(amount_paise) = 'integer' AND amount_paise > 0),
      currency TEXT NOT NULL CHECK (currency = 'INR'),
      category_id TEXT,
      merchant TEXT,
      source TEXT,
      note TEXT,
      occurred_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      CHECK (
        (kind = 'income' AND source IS NOT NULL AND category_id IS NULL)
        OR (kind <> 'income' AND category_id IS NOT NULL AND merchant IS NOT NULL)
      )
    )`,
    'CREATE INDEX transactions_occurred_at ON transactions (occurred_at)',
    `CREATE TABLE recurring_bills (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      amount_paise INTEGER NOT NULL
        CHECK (typeof(amount_paise) = 'integer' AND amount_paise > 0),
      due_day INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31),
      category_id TEXT NOT NULL
    )`,
    `CREATE TABLE settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    )`,
  ],
  // 2 — Spends captured from payment notifications (ADR 0006). Only parsed
  // fields are kept; the raw notification text is never stored.
  [
    `CREATE TABLE captured_spends (
      id TEXT PRIMARY KEY NOT NULL,
      source_package TEXT NOT NULL,
      amount_paise INTEGER NOT NULL
        CHECK (typeof(amount_paise) = 'integer' AND amount_paise > 0),
      payee TEXT,
      posted_at TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'dismissed')),
      transaction_id TEXT REFERENCES transactions (id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      -- Only a confirmed capture points at a transaction (which may later be
      -- deleted by the user, leaving NULL).
      CHECK (status = 'confirmed' OR transaction_id IS NULL)
    )`,
    'CREATE INDEX captured_spends_status ON captured_spends (status, posted_at)',
  ],
  // 3 — Monthly spending limits per category (standing amounts, every month).
  // The overall monthly budget stays in settings (monthly_budget_paise).
  [
    `CREATE TABLE category_budgets (
      category_id TEXT PRIMARY KEY NOT NULL,
      amount_paise INTEGER NOT NULL
        CHECK (typeof(amount_paise) = 'integer' AND amount_paise > 0)
    )`,
  ],
  // 4 — Bills marked paid, per month (F2 fix). The linked spend is the
  // payment: deleting it removes this row, so the bill is unpaid again and
  // money never counts twice.
  [
    `CREATE TABLE bill_payments (
      bill_id TEXT NOT NULL REFERENCES recurring_bills (id) ON DELETE CASCADE,
      month TEXT NOT NULL CHECK (month GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]'),
      transaction_id TEXT NOT NULL UNIQUE
        REFERENCES transactions (id) ON DELETE CASCADE,
      expected_paise INTEGER NOT NULL
        CHECK (typeof(expected_paise) = 'integer' AND expected_paise > 0),
      created_at TEXT NOT NULL,
      PRIMARY KEY (bill_id, month)
    )`,
  ],
  // 5 — Category rules the user asked for ("Always use Food for Test Cafe").
  // Keyed by the normalised merchant (src/core/categoryRules.ts). Like
  // category_budgets, category_id isn't constrained here: SQLite can't alter a
  // CHECK, so a new category would need a table rebuild. It's validated in
  // TypeScript on write and on read instead.
  [
    `CREATE TABLE category_rules (
      merchant_key TEXT PRIMARY KEY NOT NULL
        CHECK (length(merchant_key) BETWEEN 1 AND 100),
      merchant_name TEXT NOT NULL
        CHECK (length(merchant_name) BETWEEN 1 AND 60),
      category_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
  ],
  // 6 — Transfers between the user's own accounts (F1, ADR 0007). A separate
  // table, not a new `transactions` kind: every spend and income total reads
  // `transactions`, so a transfer can never be counted as either. The upper
  // limit (₹1 crore) is checked in TypeScript, like transactions, so it can
  // change without a table rebuild.
  [
    `CREATE TABLE transfers (
      id TEXT PRIMARY KEY NOT NULL,
      from_account_id TEXT NOT NULL REFERENCES accounts (id),
      to_account_id TEXT NOT NULL REFERENCES accounts (id),
      amount_paise INTEGER NOT NULL
        CHECK (typeof(amount_paise) = 'integer' AND amount_paise > 0),
      currency TEXT NOT NULL CHECK (currency = 'INR'),
      note TEXT CHECK (note IS NULL OR length(note) BETWEEN 1 AND 60),
      occurred_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      CHECK (from_account_id <> to_account_id)
    )`,
    'CREATE INDEX transfers_occurred_at ON transfers (occurred_at)',
    // For the "can this account be deleted?" count and FK checks.
    'CREATE INDEX transfers_from_account ON transfers (from_account_id)',
    'CREATE INDEX transfers_to_account ON transfers (to_account_id)',
  ],
];

/** Brings the schema up to date. Each migration runs in its own transaction. */
export async function migrate(db: SqlDatabase): Promise<number> {
  const { rows } = await db.execute('PRAGMA user_version');
  const current = Number(rows[0]?.user_version ?? 0);

  for (let version = current; version < MIGRATIONS.length; version++) {
    await db.transaction(async tx => {
      for (const statement of MIGRATIONS[version]) {
        await tx.execute(statement);
      }
      // PRAGMA can't take bound parameters; `version` is our own integer.
      await tx.execute(`PRAGMA user_version = ${version + 1}`);
    });
  }
  return MIGRATIONS.length;
}
