import { MAX_ENTRY_PAISE, assertPaise, sumPaise } from './money';
import { looksLikeAccountNumber } from './sensitiveText';
import type { Account, AccountKind, CurrencyCode, Paise } from './types';

/**
 * Money moved between two of the user's own accounts: an ATM withdrawal
 * (bank → cash), a wallet top-up (bank → wallet) or a card-bill payment
 * (bank → card). It is neither spending nor income, so it lives in its own
 * table and never reaches any spend or income total (ADR 0007, F1).
 */
export interface Transfer {
  id: string;
  /** Discriminates a transfer from a Transaction when both share a list. */
  kind: 'transfer';
  fromAccountId: string;
  toAccountId: string;
  currency: CurrencyCode;
  /** Always positive; the direction is from → to. */
  amount: Paise;
  /** UTC ISO-8601 instant. */
  occurredAt: string;
  /** Optional, trimmed, 1–60 characters. */
  note: string | null;
}

/** A transfer with its accounts' names, for lists and exports. */
export interface TransferListItem extends Transfer {
  fromName: string;
  toName: string;
}

export const MAX_TRANSFER_NOTE_LENGTH = 60;

/**
 * How moving `amount` out of (or into) an account changes its stored balance.
 *
 * Bank, cash and wallet balances are money you have: out lowers, in raises.
 * A credit card's balance is the amount owed (a positive number), so it runs
 * the other way: paying the card (money in) lowers what's owed, and taking
 * money out of it (a cash advance, a card-funded wallet top-up) raises it.
 */
export function balanceDelta(
  kind: AccountKind,
  direction: 'out' | 'in',
  amount: Paise,
): Paise {
  assertPaise(amount);
  const assetDelta = direction === 'in' ? amount : -amount;
  return kind === 'credit_card' ? -assetDelta : assetDelta;
}

export interface BalanceChange {
  accountId: string;
  delta: Paise;
}

/**
 * The two balance changes a transfer makes. `sign` -1 gives the exact
 * reversal, used when a transfer is edited or deleted.
 */
export function transferEffects(
  from: Pick<Account, 'id' | 'kind'>,
  to: Pick<Account, 'id' | 'kind'>,
  amount: Paise,
  sign: 1 | -1 = 1,
): [BalanceChange, BalanceChange] {
  return [
    {
      accountId: from.id,
      delta: sign * balanceDelta(from.kind, 'out', amount),
    },
    { accountId: to.id, delta: sign * balanceDelta(to.kind, 'in', amount) },
  ];
}

export interface TransferInput {
  fromAccountId: string;
  toAccountId: string;
  amount: Paise;
  note?: string | null;
}

export type TransferProblem =
  | 'unknown_account'
  | 'same_account'
  | 'not_positive'
  | 'too_large'
  | 'note_too_long'
  | 'note_account_number';

const PROBLEM_TEXT: Record<TransferProblem, string> = {
  unknown_account: 'Pick two of your accounts',
  same_account: 'Pick two different accounts',
  not_positive: 'A transfer needs an amount above ₹0',
  too_large: 'A transfer can be at most ₹1 crore',
  note_too_long: `Keep the note to ${MAX_TRANSFER_NOTE_LENGTH} characters`,
  note_account_number: 'Use a note, not an account or card number',
};

export function transferProblemText(problem: TransferProblem): string {
  return PROBLEM_TEXT[problem];
}

/** The trimmed note, or null when empty. Doesn't validate it. */
export function normaliseTransferNote(
  raw: string | null | undefined,
): string | null {
  const note = (raw ?? '').trim();
  return note === '' ? null : note;
}

export function transferNoteProblem(
  raw: string | null | undefined,
): TransferProblem | null {
  const note = normaliseTransferNote(raw);
  if (note === null) {
    return null;
  }
  if (note.length > MAX_TRANSFER_NOTE_LENGTH) {
    return 'note_too_long';
  }
  // Same rule as account names and income sources: never store account numbers.
  return looksLikeAccountNumber(note) ? 'note_account_number' : null;
}

/**
 * Why a transfer can't be saved, or null if it can. `accountIds` are the
 * accounts that exist; pass null to skip that check (the database checks it
 * again inside the write).
 */
export function transferProblem(
  input: TransferInput,
  accountIds: ReadonlySet<string> | null,
): TransferProblem | null {
  if (
    accountIds &&
    (!accountIds.has(input.fromAccountId) || !accountIds.has(input.toAccountId))
  ) {
    return 'unknown_account';
  }
  if (input.fromAccountId === input.toAccountId) {
    return 'same_account';
  }
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
    return 'not_positive';
  }
  if (input.amount > MAX_ENTRY_PAISE) {
    return 'too_large';
  }
  return transferNoteProblem(input.note);
}

/** Throws a RangeError explaining the first problem, if any. */
export function assertValidTransfer(
  input: TransferInput,
  accountIds: ReadonlySet<string> | null,
): void {
  const problem = transferProblem(input, accountIds);
  if (problem) {
    throw new RangeError(transferProblemText(problem));
  }
}

/**
 * Accounts after applying (sign 1) or reversing (sign -1) a transfer. Pure;
 * the repository makes the same changes in SQL. Throws for an invalid one.
 */
export function applyTransfer(
  accounts: readonly Account[],
  input: TransferInput,
  sign: 1 | -1 = 1,
): Account[] {
  const byId = new Map(accounts.map(a => [a.id, a]));
  assertValidTransfer(input, new Set(byId.keys()));
  // Both exist: assertValidTransfer checked them above.
  const from = byId.get(input.fromAccountId) as Account;
  const to = byId.get(input.toAccountId) as Account;
  const changes = new Map(
    transferEffects(from, to, input.amount, sign).map(c => [
      c.accountId,
      c.delta,
    ]),
  );
  return accounts.map(a => {
    const delta = changes.get(a.id);
    return delta === undefined
      ? a
      : { ...a, balance: sumPaise([a.balance, delta]) };
  });
}

export type TransferWarning =
  /** Moving more than the source account holds (balances are estimates). */
  | { kind: 'exceeds_balance'; available: Paise }
  /** Paying a card more than Arth thinks is owed; it will show a credit. */
  | { kind: 'exceeds_card_due'; due: Paise };

/**
 * Soft warnings for the form. Never a block: balances are typed-in estimates
 * (F4), so Arth's figure can be the wrong one.
 */
export function transferWarnings(
  from: Account | undefined,
  to: Account | undefined,
  amount: Paise | null,
): TransferWarning[] {
  if (amount === null || amount <= 0) {
    return [];
  }
  const warnings: TransferWarning[] = [];
  if (from && from.kind !== 'credit_card' && amount > from.balance) {
    warnings.push({ kind: 'exceeds_balance', available: from.balance });
  }
  if (to && to.kind === 'credit_card' && amount > to.balance) {
    warnings.push({ kind: 'exceeds_card_due', due: to.balance });
  }
  return warnings;
}

/**
 * The card a "Pay card bill" shortcut should preselect: the one owing the
 * most (ties: by name). Null when no card has anything owed.
 */
export function cardToPay(accounts: readonly Account[]): Account | null {
  const owing = accounts
    .filter(a => a.kind === 'credit_card' && a.balance > 0)
    .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
  return owing[0] ?? null;
}

const CARD_BILL_WORDS = /card bill|credit card|card payment/i;

/**
 * True when a spend's description or a bill's name sounds like paying a
 * credit-card bill. The card's spends were already counted when they were
 * made, so recording the payment as a spend counts them twice: it should be
 * a transfer ("Pay card bill"). A soft hint only, never a block.
 */
export function looksLikeCardBillPayment(text: string): boolean {
  return CARD_BILL_WORDS.test(text);
}
