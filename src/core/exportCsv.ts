import { toIstDate } from './dates';
import type { Account, Transaction } from './types';

const HEADER = [
  'Date (IST)',
  'Type',
  'Amount (INR)',
  'Category',
  'Description',
  'Account',
];

/** Paise as a plain decimal string, e.g. 125050 → "1250.50". Exact; no floats. */
function rupees(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(
    2,
    '0',
  )}`;
}

/**
 * One CSV cell. Quoted when needed (RFC 4180). Text starting with = + - @ or a
 * tab/CR gets a leading apostrophe so a spreadsheet shows it as text instead
 * of running it as a formula (CSV injection): descriptions can come from
 * notifications other apps wrote.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function istDate(iso: string): string {
  const { year, month, day } = toIstDate(iso);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(
    2,
    '0',
  )}`;
}

/** All transactions as CSV, oldest first, with IST dates and exact amounts. */
export function transactionsToCsv(
  transactions: readonly Transaction[],
  accounts: readonly Account[],
  categoryName: (
    id: Exclude<Transaction, { kind: 'income' }>['categoryId'],
  ) => string,
): string {
  const accountName = new Map(accounts.map(a => [a.id, a.name]));
  const rows = [...transactions]
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt))
    .map(tx => [
      istDate(tx.occurredAt),
      tx.kind,
      rupees(tx.amount),
      tx.kind === 'income' ? '' : categoryName(tx.categoryId),
      tx.kind === 'income' ? tx.source : tx.merchant,
      accountName.get(tx.accountId) ?? '',
    ]);
  return (
    [HEADER, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n') +
    '\r\n'
  );
}
