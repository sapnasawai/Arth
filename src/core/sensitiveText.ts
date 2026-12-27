/**
 * True when text looks like it contains a bank account or card number, which
 * Arth must never store (SECURITY_BASELINE: no account numbers).
 *
 * Separators of any kind are ignored ("1234.5678.9012", "1234/5678/9012",
 * "1234_5678", "1,234,567,890"), and digits from any script count, so the
 * Devanagari "१२३४५६७८९०" is caught too. Masked forms like "••0000" or
 * "XXXX1234" stay allowed: a letter breaks the run of digits.
 */
export function looksLikeAccountNumber(text: string): boolean {
  const lettersAndDigits = text.replace(/[^\p{L}\p{N}]/gu, '');
  return /\p{Nd}{9,}/u.test(lettersAndDigits);
}
