import {
  assertPaise,
  formatInr,
  formatInrCompact,
  formatPaiseForInput,
  parseRupeesInput,
  sumPaise,
} from '../money';

describe('assertPaise / sumPaise', () => {
  it('rejects fractional and unsafe numbers', () => {
    expect(() => assertPaise(10.5)).toThrow(RangeError);
    expect(() => assertPaise(Number.NaN)).toThrow(RangeError);
    expect(() => assertPaise(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });

  it('sums integers, including negatives and an empty list', () => {
    expect(sumPaise([100, 250, -50])).toBe(300);
    expect(sumPaise([])).toBe(0);
  });

  it('throws when the total overflows', () => {
    expect(() => sumPaise([Number.MAX_SAFE_INTEGER, 1])).toThrow(RangeError);
  });
});

describe('formatInr', () => {
  it.each([
    [0, '₹0'],
    [99_900, '₹999'],
    [1_00_000, '₹1,000'],
    [12_456_049, '₹1,24,560'],
    [12_34_56_78_00, '₹1,23,45,678'],
    [50, '₹1'], // 50 paise rounds half up
    [-1_50_000, '-₹1,500'],
    [-1, '₹0'], // no "-₹0"
  ])('formats %i paise as %s', (paise, expected) => {
    expect(formatInr(paise)).toBe(expected);
  });

  it('shows paise when asked', () => {
    expect(formatInr(12_345, { showPaise: true })).toBe('₹123.45');
    expect(formatInr(5, { showPaise: true })).toBe('₹0.05');
    expect(formatInr(-12_34_56_700, { showPaise: true })).toBe(
      '-₹12,34,567.00',
    );
  });

  it('rejects non-integer input', () => {
    expect(() => formatInr(1.5)).toThrow(RangeError);
  });
});

describe('formatInrCompact', () => {
  it.each([
    [85_000, '₹850'],
    [45_00_000, '₹45K'],
    [12_456_049, '₹1.2L'],
    [50_00_000_00, '₹50L'],
    [99_99_999_00, '₹1Cr'], // rounds up into the next unit
    [-45_00_000, '-₹45K'],
    [0, '₹0'],
  ])('formats %i paise as %s', (paise, expected) => {
    expect(formatInrCompact(paise)).toBe(expected);
  });
});

describe('parseRupeesInput', () => {
  it.each([
    ['20', 20_00],
    ['20.5', 20_50],
    ['20.50', 20_50],
    ['0.29', 29], // where parseFloat * 100 would give 28.999…
    ['1,250', 1_250_00],
    ['₹ 99.9', 99_90],
    ['5.', 5_00],
    ['1,00,00,000', 1_00_00_000_00], // exactly ₹1 crore
  ])('parses %p as %p paise', (input, expected) => {
    expect(parseRupeesInput(input)).toBe(expected);
  });

  it.each([
    [''],
    ['0'],
    ['0.00'],
    ['-20'],
    ['20.505'], // more than 2 decimals
    ['abc'],
    ['1e3'],
    ['.5'],
    ['1,00,00,000.01'], // over ₹1 crore
  ])('rejects %p', input => {
    expect(parseRupeesInput(input)).toBeNull();
  });
});

describe('formatPaiseForInput', () => {
  it.each([
    [20_00, '20'],
    [20_50, '20.50'],
    [5, '0.05'],
    [1_25_000_00, '125000'],
  ])('formats %i as %p and parses back to the same paise', (paise, text) => {
    expect(formatPaiseForInput(paise)).toBe(text);
    expect(parseRupeesInput(text)).toBe(paise);
  });
});
