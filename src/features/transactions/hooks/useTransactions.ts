import { useCallback, useEffect, useRef, useState } from 'react';
import type { TransferListItem } from '../../../core/transfers';
import type { Transaction } from '../../../core/types';
import type { TransactionRepository } from '../../../data/repositories/transactionRepository';
import type { TransferRepository } from '../../../data/repositories/transferRepository';

export type TransactionsState =
  | { status: 'loading' }
  | { status: 'error' }
  | {
      status: 'ready';
      transactions: Transaction[];
      /** Shown in the list, never counted as spent or received (F1). */
      transfers: TransferListItem[];
    };

const NO_TRANSFERS = async (): Promise<TransferListItem[]> => [];

/**
 * Loads every transaction (and transfer, when a source is given); `refresh`
 * re-reads quietly, keeping the list on screen.
 */
export function useTransactions(
  repository: TransactionRepository,
  transferSource?: Pick<TransferRepository, 'listTransfers'>,
) {
  const [state, setState] = useState<TransactionsState>({ status: 'loading' });
  const requestId = useRef(0);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      const id = ++requestId.current;
      if (!silent) {
        setState({ status: 'loading' });
      }
      try {
        const [transactions, transfers] = await Promise.all([
          repository.listTransactions(),
          transferSource ? transferSource.listTransfers() : NO_TRANSFERS(),
        ]);
        if (id === requestId.current) {
          setState({ status: 'ready', transactions, transfers });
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
    [repository, transferSource],
  );

  useEffect(() => {
    load();
  }, [load]);

  const reload = useCallback(() => load(), [load]);
  const refresh = useCallback(() => load({ silent: true }), [load]);
  return { state, reload, refresh };
}
