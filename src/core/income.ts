/** Longest income source we store; matches the spend note's limit. */
export const MAX_SOURCE_LENGTH = 60;

/**
 * 9+ digits in a row looks like a bank account or card number, which Arth must
 * never store (SECURITY_BASELINE: no account numbers). Same rule as account
 * names, so "Salary from XXXX1234" is fine but a pasted account number isn't.
 */
const LOOKS_LIKE_ACCOUNT_NUMBER = /\d{9,}/;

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
  // Spaces and dashes are ignored, so "1234 5678 9012" is caught too.
  if (LOOKS_LIKE_ACCOUNT_NUMBER.test(source.replace(/[\s-]/g, ''))) {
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
