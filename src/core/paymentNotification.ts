import { MAX_ENTRY_PAISE } from './money';
import type { Paise } from './types';

/**
 * Apps whose notifications Arth may read (ADR 0006, owner decision O13).
 * Package names verified against their Google Play listings on 2026-12-25.
 * The native listener drops every other app's notifications before they
 * reach this code; this list is checked again here as a second line.
 */
export const CAPTURE_SOURCES: Readonly<Record<string, string>> = Object.freeze({
  'com.google.android.apps.nbu.paisa.user': 'Google Pay',
  'com.phonepe.app': 'PhonePe',
  'net.one97.paytm': 'Paytm',
  'in.org.npci.upiapp': 'BHIM',
});

/**
 * `adb shell cmd notification post` posts as this package. Accepted only when
 * the caller opts in — development builds — so synthetic notifications can
 * drive tests without real payment apps (ADR 0006 §8). Never in release.
 */
export const TEST_SOURCE = 'com.android.shell';

export interface CaptureOptions {
  /** Accept TEST_SOURCE. Pass `__DEV__`; defaults to false. */
  allowTestSource?: boolean;
}

/** Own-key lookup: `in` would also accept prototype keys like "constructor". */
export function isCaptureSource(
  packageName: string,
  { allowTestSource = false }: CaptureOptions = {},
): boolean {
  return (
    Object.prototype.hasOwnProperty.call(CAPTURE_SOURCES, packageName) ||
    (allowTestSource && packageName === TEST_SOURCE)
  );
}

/** Display name for a stored source package. */
export function captureSourceName(packageName: string): string {
  if (Object.prototype.hasOwnProperty.call(CAPTURE_SOURCES, packageName)) {
    return CAPTURE_SOURCES[packageName];
  }
  return packageName === TEST_SOURCE ? 'Test notification' : packageName;
}

/** Per-field cap applied before any processing of untrusted text. */
const MAX_FIELD_CHARS = 500;

/** A notification as handed over by the native listener. Never stored. */
export interface RawNotification {
  packageName: string;
  title: string;
  text: string;
  /** When the system posted it, UTC ISO-8601. */
  postedAt: string;
}

/** What Arth keeps from a payment notification — no raw text. */
export interface CapturedSpend {
  sourcePackage: string;
  amount: Paise;
  /** Payee as written in the notification: display text, not a verified identity. */
  payee: string | null;
  postedAt: string;
}

// The number is captured greedily (any digits, commas, dots) and validated in
// toPaise, so "12.345", "10,00" or a trailing "k"/"lakh" can't be half-read.
const AMOUNT =
  /(?:₹|\brs\.?|\binr)\s*([0-9][0-9.,]*)(\s*(?:k|l|lakh|lakhs|lac|cr|crore|crores|mn|million)\b)?/gi;
const SPEND = /\b(paid|sent|debited|spent|payment of|transferred)\b/i;
// Anything that isn't a completed outgoing payment: incoming money, requests,
// reminders, failures, offers. Their presence makes the notification ambiguous.
// A deny-list is never complete, so it errs wide: a missed spend costs one
// manual entry, a wrong one corrupts the budget. Replace with per-app
// allow-listed phrasings once owner templates arrive (O14).
const NOT_A_SPEND =
  /\b(received|credited|refund(ed)?|request(ed)?|collect|reminder|due|failed|failure|declined|pending|processing|cashback|reward|offer|otp|unsuccessful|could ?n[o']t|unable|reversed|reversal|cancel(l)?ed|expired|insufficient|will be|scheduled|autopay|auto-pay|mandate|retry|on hold|under process|awaiting|initiated|asking|requesting|pay now|message|says|wrote)\b/i;
// Payment apps address the user ("You paid"); first-person text is a person
// writing — e.g. a chat message relayed by a payment app. Case-sensitive on
// purpose. The native layer also drops chat notifications (ADR 0006).
const FIRST_PERSON = /\b(I|I've|I'm|I'll|we|We)\b/;
// Money moving between the user's own accounts or paying a card bill is not a
// new spend; recording it as one double-counts (FINANCIAL_DOMAIN.md F1). Such
// notifications are dropped, never captured; the user logs them with "Move
// money" (captures only ever become spends).
const LIKELY_TRANSFER =
  /\b(credit ?card|card bill|card payment|self|own account|your account|a\/c|acct|wallet|add(ed)? money|top-?up|recharge of wallet|atm|withdraw(n|al)?)\b/i;
// Plain, Western (1,000,000) or Indian (1,00,000) grouping, optional 1–2 decimals.
const VALID_NUMBER =
  /^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/;
// ISO-8601 instant with an explicit offset, as the native bridge must send it.
const ISO_INSTANT =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;
// The payee ends at a connecting word, or at punctuation followed by a space or
// the end — not at the dots inside a UPI ID like "test.shop@okexample".
const PAYEE =
  /\bto\s+(.+?)(?=\s+(?:via|on|using|from|for|upi|ref|txn|transaction|utr|reference|is|was|has|successful(?:ly)?|completed|done)\b|[.,!|](?:\s|$)|$)/i;

function toPaise(digits: string): Paise | null {
  if (!VALID_NUMBER.test(digits)) {
    return null; // "10,00", "1,,000", "12.345", "1.2.3" — refuse rather than guess
  }
  const [rupees, decimals = ''] = digits.replace(/,/g, '').split('.');
  if (!/^\d{1,9}$/.test(rupees)) {
    return null;
  }
  const paise = Number(rupees) * 100 + Number(decimals.padEnd(2, '0'));
  return paise > 0 && paise <= MAX_ENTRY_PAISE ? paise : null;
}

/**
 * Extracts a completed spend from a payment-app notification, or returns null.
 *
 * Deliberately strict: it needs exactly one ₹ amount and a spend word, and no
 * hint of anything else. A missed capture costs the user one manual entry; a
 * wrong amount would silently corrupt their budget.
 *
 * ⚠️ The phrasings handled are ASSUMPTIONS until the owner provides real format
 * templates with fake values (decision O14). Unknown formats return null.
 */
export function parsePaymentNotification(
  raw: RawNotification,
  options: CaptureOptions = {},
): CapturedSpend | null {
  // This crosses the native bridge, so the declared type isn't trusted.
  const fields: unknown[] = [
    raw?.packageName,
    raw?.title,
    raw?.text,
    raw?.postedAt,
  ];
  if (!fields.every(f => typeof f === 'string')) {
    return null;
  }
  const postedMs = ISO_INSTANT.test(raw.postedAt)
    ? Date.parse(raw.postedAt)
    : Number.NaN;
  if (!isCaptureSource(raw.packageName, options) || Number.isNaN(postedMs)) {
    return null;
  }
  if (raw.title.length > MAX_FIELD_CHARS || raw.text.length > MAX_FIELD_CHARS) {
    return null;
  }
  // Android 15+ may redact sensitive content; empty text simply yields null.
  const text = `${raw.title} ${raw.text}`.replace(/\s+/g, ' ').trim();
  if (
    text.length === 0 ||
    text.length > 500 ||
    !SPEND.test(text) ||
    NOT_A_SPEND.test(text) ||
    FIRST_PERSON.test(text) ||
    LIKELY_TRANSFER.test(text)
  ) {
    return null;
  }

  const amounts = new Set<Paise>();
  for (const match of text.matchAll(AMOUNT)) {
    // A multiplier ("₹1.5k", "₹5 lakh") would be read as a far smaller amount.
    const paise = match[2] ? null : toPaise(match[1].replace(/[.,]+$/, ''));
    if (paise === null) {
      return null; // a malformed amount makes the whole notification untrustworthy
    }
    amounts.add(paise);
  }
  if (amounts.size !== 1) {
    return null; // none, or several different amounts (e.g. balance shown too)
  }

  const payeeMatch = PAYEE.exec(text);
  // \p{M} keeps Indic vowel signs; slicing by code point never splits a character.
  const payee = payeeMatch
    ? [...payeeMatch[1].replace(/[^\p{L}\p{M}\p{N} .&'@_-]/gu, '').trim()]
        .slice(0, 60)
        .join('')
        .trim() || null
    : null;

  return {
    sourcePackage: raw.packageName,
    amount: [...amounts][0],
    payee,
    // Normalised to UTC so stored text sorts chronologically (CLAUDE.md: store UTC).
    postedAt: new Date(postedMs).toISOString(),
  };
}
