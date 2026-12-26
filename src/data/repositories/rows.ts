import { assertPaise } from '../../core/money';
import {
  ACCOUNT_KINDS,
  CATEGORY_IDS,
  type Account,
  type BillPayment,
  type CategoryId,
  type Transaction,
} from '../../core/types';
import type { RecurringBill } from '../../features/dashboard/api/DashboardRepository';
import type { SqlExecutor, SqlRow } from '../db/SqlDatabase';

// Rows from storage are external data: validate them before trusting the types.

function text(row: SqlRow, column: string): string {
  const value = row[column];
  if (typeof value !== 'string') {
    throw new TypeError(`Expected text in column ${column}`);
  }
  return value;
}

function paise(row: SqlRow, column: string, { positive = false } = {}): number {
  const value = assertPaise(Number(row[column]));
  if (positive && value <= 0) {
    throw new RangeError(`Expected a positive amount in column ${column}`);
  }
  return value;
}

function oneOf<T extends string>(
  row: SqlRow,
  column: string,
  allowed: readonly T[],
): T {
  const value = text(row, column);
  if (!(allowed as readonly string[]).includes(value)) {
    throw new RangeError(`Unexpected value in column ${column}`);
  }
  return value as T;
}

export function rowToAccount(row: SqlRow): Account {
  return {
    id: text(row, 'id'),
    name: text(row, 'name'),
    kind: oneOf(row, 'kind', ACCOUNT_KINDS),
    currency: oneOf(row, 'currency', ['INR'] as const),
    balance: paise(row, 'balance_paise'),
  };
}

export function rowToTransaction(row: SqlRow): Transaction {
  const base = {
    id: text(row, 'id'),
    accountId: text(row, 'account_id'),
    currency: oneOf(row, 'currency', ['INR'] as const),
    amount: paise(row, 'amount_paise', { positive: true }),
    occurredAt: text(row, 'occurred_at'),
  };
  if (Number.isNaN(Date.parse(base.occurredAt))) {
    throw new RangeError('Invalid occurred_at');
  }
  const kind = oneOf(row, 'kind', ['expense', 'refund', 'income'] as const);
  if (kind === 'income') {
    return { ...base, kind, source: text(row, 'source') };
  }
  return {
    ...base,
    kind,
    categoryId: oneOf<CategoryId>(row, 'category_id', CATEGORY_IDS),
    merchant: text(row, 'merchant'),
  };
}

export function rowToBill(row: SqlRow): RecurringBill {
  return {
    id: text(row, 'id'),
    name: text(row, 'name'),
    amount: paise(row, 'amount_paise', { positive: true }),
    dueDay: Number(row.due_day),
    categoryId: oneOf<CategoryId>(row, 'category_id', CATEGORY_IDS),
  };
}

export async function insertAccount(
  db: SqlExecutor,
  a: Account,
): Promise<void> {
  await db.execute(
    'INSERT INTO accounts (id, name, kind, currency, balance_paise) VALUES (?, ?, ?, ?, ?)',
    [a.id, a.name, a.kind, a.currency, a.balance],
  );
}

export async function insertTransaction(
  db: SqlExecutor,
  tx: Transaction,
  createdAt: string,
): Promise<void> {
  const isIncome = tx.kind === 'income';
  await db.execute(
    `INSERT INTO transactions
      (id, account_id, kind, amount_paise, currency, category_id, merchant, source, occurred_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      tx.id,
      tx.accountId,
      tx.kind,
      tx.amount,
      tx.currency,
      isIncome ? null : tx.categoryId,
      isIncome ? null : tx.merchant,
      isIncome ? tx.source : null,
      tx.occurredAt,
      createdAt,
    ],
  );
}

export async function insertBill(
  db: SqlExecutor,
  b: RecurringBill,
): Promise<void> {
  await db.execute(
    'INSERT INTO recurring_bills (id, name, amount_paise, due_day, category_id) VALUES (?, ?, ?, ?, ?)',
    [b.id, b.name, b.amount, b.dueDay, b.categoryId],
  );
}

export async function setSetting(
  db: SqlExecutor,
  key: string,
  value: string,
): Promise<void> {
  await db.execute(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}

/**
 * The stored monthly budget, or null when unset or not a valid positive
 * amount. Shared by Home and Budgets so both read the same value the same way.
 */
export function parseStoredBudget(value: unknown): number | null {
  const parsed = value == null ? NaN : Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/** Reads bill payments joined with the amount of the spend that paid them. */
export const BILL_PAYMENTS_SQL = `SELECT p.bill_id, p.month, p.transaction_id,
    p.expected_paise, t.amount_paise AS actual_paise
  FROM bill_payments p JOIN transactions t ON t.id = p.transaction_id`;

export function rowToBillPayment(row: SqlRow): BillPayment {
  return {
    billId: text(row, 'bill_id'),
    month: text(row, 'month'),
    transactionId: text(row, 'transaction_id'),
    expected: paise(row, 'expected_paise', { positive: true }),
    actual: paise(row, 'actual_paise', { positive: true }),
  };
}

export async function insertBillPayment(
  db: SqlExecutor,
  p: Pick<BillPayment, 'billId' | 'month' | 'transactionId' | 'expected'>,
  createdAt: string,
): Promise<void> {
  await db.execute(
    'INSERT INTO bill_payments (bill_id, month, transaction_id, expected_paise, created_at) VALUES (?, ?, ?, ?, ?)',
    [p.billId, p.month, p.transactionId, p.expected, createdAt],
  );
}
