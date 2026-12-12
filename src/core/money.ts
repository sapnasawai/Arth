import type { Paise } from './types';

/** Throws if `value` is not a safe integer — the only valid shape for paise. */
export function assertPaise(value: number): Paise {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Expected an integer number of paise, got ${value}`);
  }
  return value;
}

export function sumPaise(values: readonly Paise[]): Paise {
  let total = 0;
  for (const value of values) {
    total += assertPaise(value);
  }
  // Each addend is safe, but the running total could still overflow.
  return assertPaise(total);
}

/** Groups digits the Indian way: 12345678 → "1,23,45,678" (lakh, crore). */
function groupIndian(digits: string): string {
  if (digits.length <= 3) {
    return digits;
  }
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${lastThree}`;
}

export interface FormatInrOptions {
  /** Show two decimal places. Default false: rounds to the nearest rupee. */
  showPaise?: boolean;
}

/**
 * Formats paise for display, e.g. 12456049 → "₹1,24,560".
 *
 * Hand-written rather than `Intl.NumberFormat('en-IN')` so output is identical
 * on every Hermes build and in Jest, and so it is easy to test.
 */
export function formatInr(
  paise: Paise,
  { showPaise = false }: FormatInrOptions = {},
): string {
  assertPaise(paise);
  const abs = Math.abs(paise);

  if (!showPaise) {
    const rupees = Math.round(abs / 100);
    // Avoid "-₹0" when a tiny negative amount rounds away.
    const sign = paise < 0 && rupees > 0 ? '-' : '';
    return `${sign}₹${groupIndian(String(rupees))}`;
  }
  const sign = paise < 0 ? '-' : '';
  const rupees = Math.floor(abs / 100);
  const remainder = String(abs % 100).padStart(2, '0');
  return `${sign}₹${groupIndian(String(rupees))}.${remainder}`;
}

const COMPACT_UNITS = [
  { threshold: 1_00_00_000_00, suffix: 'Cr' }, // ₹1 crore in paise
  { threshold: 1_00_000_00, suffix: 'L' }, // ₹1 lakh in paise
  { threshold: 1_000_00, suffix: 'K' }, // ₹1 thousand in paise
] as const;

/**
 * Short form for tight spaces such as chart labels: "₹1.2L", "₹45K", "₹850".
 * Display only — the result is lossy and must never be parsed back.
 */
export function formatInrCompact(paise: Paise): string {
  assertPaise(paise);
  const abs = Math.abs(paise);

  for (const { threshold, suffix } of COMPACT_UNITS) {
    // Round first, then pick the unit, so ₹99.99L shows as "₹1Cr", not "₹100L".
    // One decimal, with a trailing ".0" dropped: 1.0L → 1L.
    const scaled = Math.round((abs / threshold) * 10) / 10;
    if (scaled >= 1) {
      const sign = paise < 0 ? '-' : '';
      return `${sign}₹${String(scaled)}${suffix}`;
    }
  }
  const rupees = Math.round(abs / 100);
  const sign = paise < 0 && rupees > 0 ? '-' : '';
  return `${sign}₹${String(rupees)}`;
}
