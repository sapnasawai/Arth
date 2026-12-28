import type { AccountKind } from '../../core/types';
import type { IconName } from '../../ui';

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

/** The icon tile for each kind of account, beside its name in lists. */
export const KIND_ICON: Record<AccountKind, IconName> = {
  bank: 'bank',
  cash: 'cash',
  wallet: 'wallet',
  credit_card: 'credit-card',
};
