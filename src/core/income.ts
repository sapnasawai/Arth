import { looksLikeAccountNumber } from './sensitiveText';

/** Longest income source we store; matches the spend note's limit. */
export const MAX_SOURCE_LENGTH = 60;

export type SourceProblem = 'empty' | 'too_long' | 'account_number';

/** Why a typed income source can't be saved, or null if it can (after trimming). */
export function incomeSourceProblem(raw: string): SourceProblem | null {
  const source = raw.trim();
  if (source.length === 0) {
    return 'empty';
  }
  if (source.length > MAX_SOURCE_LENGTH) {
    return 'too_long';
  }
  // Same rule as account names: "Salary XXXX1234" is fine, an account number isn't.
  if (looksLikeAccountNumber(source)) {
    return 'account_number';
  }
  return null;
}

/** The trimmed source, or throws a RangeError explaining what's wrong. */
export function validateIncomeSource(raw: string): string {
  const problem = incomeSourceProblem(raw);
  if (problem === 'empty' || problem === 'too_long') {
    throw new RangeError(
      `Income needs a source of up to ${MAX_SOURCE_LENGTH} characters`,
    );
  }
  if (problem === 'account_number') {
    throw new RangeError('Use a name, not an account or card number');
  }
  return raw.trim();
}

export type IncomeSourceHint = 'own_transfer' | null;

/**
 * Sources that suggest money moved between the user's own accounts (an ATM
 * withdrawal, a wallet top-up). That isn't income, and logging it as income
 * inflates income and "left over" until a transfer kind exists (F1). A soft
 * warning only: "Self-employed work" or a real "Top-up bonus" may be fine.
 */
const OWN_TRANSFER_WORDS = /transfer|self|atm|top.?up|own account/i;

export function incomeSourceHint(raw: string): IncomeSourceHint {
  return OWN_TRANSFER_WORDS.test(raw) ? 'own_transfer' : null;
}
