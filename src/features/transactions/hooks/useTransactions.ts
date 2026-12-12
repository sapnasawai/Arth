import { useCallback, useEffect, useRef, useState } from 'react';
import type { Transaction } from '../../../core/types';
import type { TransactionRepository } from '../../../data/repositories/transactionRepository';

export type TransactionsState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; transactions: Transaction[] };

/** Loads every transaction; `refresh` re-reads quietly, keeping the list on screen. */
export function useTransactions(repository: TransactionRepository) {
  const [state, setState] = useState<TransactionsState>({ status: 'loading' });
  const requestId = useRef(0);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      const id = ++requestId.current;
      if (!silent) {
        setState({ status: 'loading' });
      }
      try {
        const transactions = await repository.listTransactions();
        if (id === requestId.current) {
          setState({ status: 'ready', transactions });
        }
      } catch {
        // Not logged: could contain financial data.
        if (id === requestId.current) {
          setState(prev =>
            silent && prev.status === 'ready' ? prev : { status: 'error' },
          );
        }
      }
    },
    [repository],
  );

  useEffect(() => {
    load();
  }, [load]);

  const reload = useCallback(() => load(), [load]);
  const refresh = useCallback(() => load({ silent: true }), [load]);
  return { state, reload, refresh };
}
