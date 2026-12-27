import type { AccountKind } from '../../core/types';

export const KIND_LABEL: Record<AccountKind, string> = {
  bank: 'Bank account',
  cash: 'Cash',
  wallet: 'Wallet',
  credit_card: 'Credit card',
};

/** What the balance means for each kind of account. */
export const BALANCE_LABEL: Record<AccountKind, string> = {
  bank: 'Current balance',
  cash: 'Cash in hand',
  wallet: 'Wallet balance',
  credit_card: 'Amount owed',
};
