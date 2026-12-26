import { dayKeyOf } from './dates';
import { sumPaise } from './money';
import type { Paise, Transaction } from './types';

export interface DayGroup {
  /** IST calendar day, `YYYY-MM-DD`. */
  dayKey: string;
  /** Net spending that day: expenses minus refunds (never income). */
  spent: Paise;
  /** Income received that day. */
  received: Paise;
  /** Newest first. */
  transactions: Transaction[];
}

/** Groups transactions by IST day, newest day first, newest transaction first. */
export function groupByDay(transactions: readonly Transaction[]): DayGroup[] {
  const sorted = [...transactions].sort(
    (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt),
  );
  const groups = new Map<string, Transaction[]>();
  for (const tx of sorted) {
    const key = dayKeyOf(tx.occurredAt);
    const list = groups.get(key);
    if (list) {
      list.push(tx);
    } else {
      groups.set(key, [tx]);
    }
  }
  return [...groups].map(([dayKey, txs]) => ({
    dayKey,
    spent: sumPaise(
      txs.map(t =>
        t.kind === 'expense' ? t.amount : t.kind === 'refund' ? -t.amount : 0,
      ),
    ),
    received: sumPaise(txs.map(t => (t.kind === 'income' ? t.amount : 0))),
    transactions: txs,
  }));
}

/** Case-insensitive match on what the user sees as the transaction's name. */
export function searchTransactions(
  transactions: readonly Transaction[],
  query: string,
): Transaction[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') {
    return [...transactions];
  }
  return transactions.filter(tx =>
    (tx.kind === 'income' ? tx.source : tx.merchant)
      .toLowerCase()
      .includes(needle),
  );
}
