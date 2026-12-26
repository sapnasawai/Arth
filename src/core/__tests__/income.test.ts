import {
  MAX_SOURCE_LENGTH,
  incomeSourceProblem,
  validateIncomeSource,
} from '../income';

describe('incomeSourceProblem / validateIncomeSource', () => {
  it.each(['Salary', 'Test Employer', 'Freelance – Test Client', 'XXXX1234'])(
    'accepts %p',
    source => {
      expect(incomeSourceProblem(source)).toBeNull();
      expect(validateIncomeSource(source)).toBe(source);
    },
  );

  it('trims surrounding spaces', () => {
    expect(validateIncomeSource('  Test Employer  ')).toBe('Test Employer');
  });

  it.each(['', '   ', '\n\t'])('rejects a blank source %p', source => {
    expect(incomeSourceProblem(source)).toBe('empty');
    expect(() => validateIncomeSource(source)).toThrow(RangeError);
  });

  it('allows exactly the maximum length, not one more', () => {
    const max = 'a'.repeat(MAX_SOURCE_LENGTH);
    expect(incomeSourceProblem(max)).toBeNull();
    expect(incomeSourceProblem(`${max}a`)).toBe('too_long');
    // Trimmed first, so padding doesn't count against the limit.
    expect(incomeSourceProblem(`  ${max}  `)).toBeNull();
  });

  it.each([
    '123456789',
    'From 000000000000',
    '1234 5678 9012',
    '1234-5678-9012-3456',
  ])('rejects %p, which looks like an account or card number', source => {
    expect(incomeSourceProblem(source)).toBe('account_number');
    expect(() => validateIncomeSource(source)).toThrow(
      'not an account or card number',
    );
  });

  it('allows short numbers such as a year or invoice count', () => {
    expect(incomeSourceProblem('Bonus 2026')).toBeNull();
    expect(incomeSourceProblem('Invoice 12345678')).toBeNull(); // 8 digits
  });
});
