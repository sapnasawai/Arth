import { looksLikeAccountNumber } from '../sensitiveText';

describe('looksLikeAccountNumber', () => {
  it.each([
    '123456789',
    '1234 5678 9012',
    '1234-5678-9012',
    '1234.5678.9012',
    '1234/5678/9012',
    '1234_5678_9012',
    '1,234,567,890',
    '(1234) 5678 9',
    'Acc: 4111\t1111\n1111 1111',
    '१२३४५६७८९०', // Devanagari
    '१२३४ ५६७८ ९०',
    '1234५६७८९', // mixed scripts still count as digits
    '٠١٢٣٤٥٦٧٨', // Arabic-Indic
  ])('flags %p', text => {
    expect(looksLikeAccountNumber(text)).toBe(true);
  });

  it.each([
    '',
    'Salary',
    '12345678', // 8 digits
    '1234.5678', // 8 digits once joined
    'XXXX1234',
    'Savings ••0000',
    'Bonus 2026 for 12 months', // letters break the run
    'Invoice A12345678B9',
  ])('allows %p', text => {
    expect(looksLikeAccountNumber(text)).toBe(false);
  });
});
