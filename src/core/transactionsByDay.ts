import { dayKeyOf } from './dates';
import { sumPaise } from './money';
import type { TransferListItem } from './transfers';
import type { Paise, Transaction } from './types';

/**
 * Anything the Transactions list shows. Transfers are listed for the record
 * but count as neither spent nor received (F1).
 */
export type ListEntry = Transaction | TransferListItem;

export interface DayGroup<T extends ListEntry = Transaction> {
  /** IST calendar day, `YYYY-MM-DD`. */
  dayKey: string;
  /** Net spending that day: expenses minus refunds (never income or transfers). */
  spent: Paise;
  /** Income received that day. */
  received: Paise;
  /** Newest first. */
  transactions: T[];
}

/** Groups entries by IST day, newest day first, newest entry first. */
export function groupByDay<T extends ListEntry>(
  transactions: readonly T[],
): DayGroup<T>[] {
  const sorted = [...transactions].sort(
    (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt),
  );
  const groups = new Map<string, T[]>();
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

function searchableText(entry: ListEntry): string {
  switch (entry.kind) {
    case 'income':
      return entry.source;
    case 'transfer':
      // What the row shows: "Savings → Cash", plus the note.
      return [entry.fromName, entry.toName, entry.note ?? ''].join('\n');
    default:
      return entry.merchant;
  }
}

/** Case-insensitive match on what the user sees as the entry's name. */
export function searchTransactions<T extends ListEntry>(
  transactions: readonly T[],
  query: string,
): T[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') {
    return [...transactions];
  }
  return transactions.filter(tx =>
    searchableText(tx).toLowerCase().includes(needle),
  );
}
