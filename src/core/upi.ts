import { MAX_ENTRY_PAISE } from './money';
import type { CategoryId, Paise } from './types';

/**
 * UPI payment details read from a QR code. Two formats exist in India:
 * - `upi://pay?pa=…&pn=…&am=…` — the UPI deep-link format (most stickers).
 * - EMVCo "BharatQR" — a tag-length-value string starting "000201", with the
 *   UPI address inside a merchant-account template (tags 26–51).
 *
 * A QR code is untrusted input: anyone can print one. Everything here is
 * validated, and nothing in it is ever executed or sent anywhere by Arth.
 */
export interface UpiPayee {
  /** UPI address (VPA), e.g. `merchant@okaxis`. */
  vpa: string;
  /** Payee name as printed in the QR, cleaned for display. */
  name: string | null;
  /** 4-digit merchant category code, present for registered merchants. */
  mcc: string | null;
  /** Amount fixed by the QR (dynamic/bill QRs); null when the payer chooses. */
  amount: Paise | null;
  note: string | null;
  /**
   * The original QR text when it's a signed `upi://` link with a fixed amount:
   * such links must be passed on unchanged or the UPI app may reject them.
   */
  passThroughUrl: string | null;
}

const MAX_QR_LENGTH = 2048;
const MAX_NAME_LENGTH = 60;
// Handle: letters/digits/.-_ ; provider: letters/digits (e.g. okaxis, ybl, paytm).
const VPA = /^[A-Za-z0-9._-]{2,256}@[A-Za-z0-9]{2,64}$/;
const AMOUNT = /^(\d{1,9})(?:\.(\d{1,2}))?$/;

function parseAmount(text: string | undefined): Paise | null {
  const match = text ? AMOUNT.exec(text.trim()) : null;
  if (!match) {
    return null;
  }
  const paise =
    Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return paise > 0 && paise <= MAX_ENTRY_PAISE ? paise : null;
}

/** Strips control characters and trims; display-only text. */
function cleanText(
  text: string | undefined,
  maxLength = MAX_NAME_LENGTH,
): string | null {
  if (!text) {
    return null;
  }
  const cleaned = text
    // Strip control characters (newlines, NUL…) a hostile QR could embed.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned === '' ? null : cleaned.slice(0, maxLength);
}

function decode(component: string): string | undefined {
  try {
    return decodeURIComponent(component.replace(/\+/g, ' '));
  } catch {
    return undefined; // malformed %-escape
  }
}

function parseUpiLink(text: string): UpiPayee | null {
  const match = /^upi:\/\/pay\?(.*)$/i.exec(text);
  if (!match) {
    return null;
  }
  // Hand-rolled: React Native's URLSearchParams is incomplete.
  const params = new Map<string, string>();
  for (const pair of match[1].split('&')) {
    const eq = pair.indexOf('=');
    if (eq > 0) {
      const key = pair.slice(0, eq).toLowerCase();
      const value = decode(pair.slice(eq + 1));
      if (value !== undefined && !params.has(key)) {
        params.set(key, value);
      }
    }
  }
  const vpa = params.get('pa')?.trim() ?? '';
  const currency = params.get('cu');
  if (
    !VPA.test(vpa) ||
    (currency !== undefined && currency.toUpperCase() !== 'INR')
  ) {
    return null;
  }
  const mc = params.get('mc');
  const amount = parseAmount(params.get('am'));
  const signed = params.has('sign');
  return {
    vpa,
    name: cleanText(params.get('pn')),
    mcc: mc && /^\d{4}$/.test(mc) ? mc : null,
    amount,
    note: cleanText(params.get('tn'), 80),
    passThroughUrl: signed && amount !== null ? text : null,
  };
}

/** Parses EMVCo tag-length-value data into a tag → value map. */
function parseTlv(data: string): Map<string, string> | null {
  const fields = new Map<string, string>();
  let i = 0;
  while (i < data.length) {
    const tag = data.slice(i, i + 2);
    const length = Number(data.slice(i + 2, i + 4));
    if (
      !/^\d{2}$/.test(tag) ||
      !Number.isInteger(length) ||
      i + 4 + length > data.length
    ) {
      return null;
    }
    fields.set(tag, data.slice(i + 4, i + 4 + length));
    i += 4 + length;
  }
  return fields;
}

/** CRC-16/CCITT-FALSE, as EMVCo QR codes use for tag 63. */
export function crc16(text: string): string {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    // eslint-disable-next-line no-bitwise
    crc ^= text.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      // eslint-disable-next-line no-bitwise
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function parseBharatQr(text: string): UpiPayee | null {
  if (!text.startsWith('000201')) {
    return null;
  }
  const fields = parseTlv(text);
  const crc = fields?.get('63');
  // The checksum covers everything up to and including "6304".
  if (!fields || !crc || crc.toUpperCase() !== crc16(text.slice(0, -4))) {
    return null;
  }
  if (fields.get('53') && fields.get('53') !== '356') {
    return null; // not Indian rupees
  }
  let vpa: string | undefined;
  for (let tag = 26; tag <= 51 && !vpa; tag++) {
    const template = fields.get(String(tag));
    const candidate = template ? parseTlv(template)?.get('01') : undefined;
    if (candidate && VPA.test(candidate)) {
      vpa = candidate;
    }
  }
  if (!vpa) {
    return null; // a card-only BharatQR without a UPI address
  }
  const mcc = fields.get('52');
  return {
    vpa,
    name: cleanText(fields.get('59')),
    mcc: mcc && /^\d{4}$/.test(mcc) && mcc !== '0000' ? mcc : null,
    amount: parseAmount(fields.get('54')),
    note: null,
    passThroughUrl: null,
  };
}

/** Reads a scanned QR's text. Returns null for anything that isn't a valid UPI payment code. */
export function parseUpiQr(raw: string): UpiPayee | null {
  const text = raw.trim();
  if (text.length === 0 || text.length > MAX_QR_LENGTH) {
    return null;
  }
  return parseUpiLink(text) ?? parseBharatQr(text);
}

export interface UpiPaymentRequest {
  payee: UpiPayee;
  amount: Paise;
  /** Our own reference, so the payment can be matched when the user returns. */
  reference: string;
}

/**
 * ⚠️ Not to be wired into the app until the owner re-decides Scan & Pay
 * (ADR 0005 update, 2026-12-25). NPCI's UPI Consolidated Circular cl. 2.8 says
 * QR and intent values must not be altered. Rebuilding the link and adding our
 * own `tr` does exactly that. Cl. 7.9 also bars intent payments to P2P QRs and
 * to offline non-verified merchants. See docs/research/REGULATORY_REGISTER.md R7.
 *
 * The `upi://pay` link handed to the user's UPI app (GPay, PhonePe, Paytm…),
 * which shows the payment and asks for the UPI PIN. Arth never moves money.
 */
export function buildUpiPaymentUrl({
  payee,
  amount,
  reference,
}: UpiPaymentRequest): string {
  if (payee.passThroughUrl) {
    return payee.passThroughUrl; // signed fixed-amount QR: must not be altered
  }
  const params: [string, string | null][] = [
    ['pa', payee.vpa],
    ['pn', payee.name],
    ['mc', payee.mcc],
    ['tr', reference],
    ['tn', payee.note],
    ['am', (amount / 100).toFixed(2)],
    ['cu', 'INR'],
  ];
  return `upi://pay?${params
    .filter((p): p is [string, string] => p[1] !== null)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&')}`;
}

/**
 * Best-guess spending category from a merchant category code (ISO 18245).
 * A guess only — the user can always change it before saving.
 */
export function categoryFromMcc(mcc: string | null): CategoryId | null {
  if (!mcc) {
    return null;
  }
  const code = Number(mcc);
  if ([5411, 5422, 5441, 5451, 5462, 5499].includes(code)) {
    return 'groceries';
  }
  if ([5811, 5812, 5813, 5814].includes(code)) {
    return 'food';
  }
  if (
    [4111, 4112, 4121, 4131, 4789, 5541, 5542, 7523].includes(code) ||
    (code >= 3000 && code <= 3350)
  ) {
    return 'transport'; // transit, taxis, fuel, parking, airlines
  }
  if (
    [
      5912, 5122, 8011, 8021, 8031, 8041, 8042, 8043, 8049, 8050, 8062, 8071,
      8099,
    ].includes(code)
  ) {
    return 'health';
  }
  if ([4812, 4814, 4816, 4899, 4900].includes(code)) {
    return 'bills'; // telecom, internet, cable, utilities
  }
  if ([7832, 7841, 7922, 7929, 7991, 7996, 7999].includes(code)) {
    return 'entertainment';
  }
  if (code === 6513) {
    return 'rent';
  }
  if (code >= 5200 && code <= 5999) {
    return 'shopping'; // retail outlets
  }
  return null;
}
