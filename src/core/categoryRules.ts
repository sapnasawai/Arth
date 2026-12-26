import { CATEGORY_IDS, type CategoryId } from './types';

/**
 * Category rules: "spends at this merchant are always <category>". Created only
 * when the user explicitly asks (the "Always use …" toggle), never silently.
 *
 * Matching is deliberately boring: one normalised key, exact match. No fuzzy
 * or partial matching, so the user can always predict which rule applied and
 * why. A rule only sets the category of *new* spends — it never rewrites
 * spends already saved (see docs/FINANCIAL_DOMAIN.md, Categorisation).
 */
export interface CategoryRule {
  /** `normaliseMerchant(merchantName)`; unique per rule. */
  merchantKey: string;
  /** The merchant as the user last wrote it, for display. */
  merchantName: string;
  categoryId: CategoryId;
}

/** Keys longer than this are cut; a rule needs a recognisable name, not a novel. */
export const MAX_MERCHANT_KEY_LENGTH = 100;
/** Display names are cut to the same length as the "What was it for" field. */
export const MAX_MERCHANT_NAME_LENGTH = 60;

/**
 * Trailing company-form words dropped from the key, so "Test Mart Pvt. Ltd."
 * and "Test Mart" are the same merchant. Kept short on purpose: only legal
 * forms that never distinguish two shops. Words like "store" or "india" are
 * NOT stripped, because they can.
 */
const COMPANY_SUFFIXES: readonly (readonly string[])[] = [
  ['private', 'limited'],
  ['private', 'ltd'],
  ['pvt', 'limited'],
  ['pvt', 'ltd'],
  ['pvt'],
  ['ltd'],
  ['limited'],
  ['llp'],
  ['inc'],
];

// Apostrophes join ("D'Mart" → "dmart"); every other character that isn't a
// letter, combining mark or digit becomes a space. Marks (\p{M}) must be kept:
// Devanagari vowel signs are marks, and dropping them would change the word.
const APOSTROPHES = /['’‘`]/gu;
const NOT_WORD = /[^\p{L}\p{M}\p{N}]+/gu;

/**
 * Drops trailing company forms until none is left ("Test Mart Pvt Limited" →
 * "test mart"), longest first so a pair goes together. A form that is the
 * whole remaining name is kept, so the key is never empty.
 */
function stripCompanySuffixes(words: readonly string[]): string[] {
  let rest = [...words];
  for (;;) {
    const suffix = COMPANY_SUFFIXES.find(
      form =>
        rest.length >= form.length &&
        form.every((word, i) => rest[rest.length - form.length + i] === word),
    );
    // Nothing to strip, or the form is the whole name ("Pvt Ltd"): done.
    if (!suffix || suffix.length === rest.length) {
      return rest;
    }
    rest = rest.slice(0, rest.length - suffix.length);
  }
}

/** Cuts by code point, so an emoji or other surrogate pair is never split. */
function cut(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length <= max ? text : chars.slice(0, max).join('').trimEnd();
}

/**
 * The key a merchant name is matched by.
 *
 * - Unicode NFKC, so full-width letters, ligatures and composed vs decomposed
 *   accents ("Café") compare equal. Ordinary Hindi/Devanagari text is unchanged
 *   by it; both sides of a match go through the same function anyway.
 * - Lower-cased (locale-independent `toLowerCase`; scripts without case, like
 *   Devanagari, are untouched).
 * - Punctuation and symbols become spaces; apostrophes are removed.
 * - Whitespace trimmed and collapsed to single spaces.
 * - Trailing company forms (Pvt Ltd, Limited, LLP, Inc…) dropped, repeatedly,
 *   but never down to nothing.
 * - Cut to `MAX_MERCHANT_KEY_LENGTH` code points.
 * - Idempotent: `normaliseMerchant(normaliseMerchant(x)) === normaliseMerchant(x)`.
 *
 * Returns '' when nothing usable is left; an empty key never matches a rule.
 */
export function normaliseMerchant(name: string): string {
  const words = name
    .normalize('NFKC')
    .toLowerCase()
    .replace(APOSTROPHES, '')
    .replace(NOT_WORD, ' ')
    .trim()
    .split(' ')
    .filter(word => word.length > 0);

  // Strip, cut, then strip again: the cut can end on " ltd" or " pvt". The
  // result is a fixed point (normalising it again changes nothing), which
  // stored keys rely on: `rowToRule` rejects a key that isn't.
  const stripped = stripCompanySuffixes(words).join(' ');
  const capped = cut(stripped, MAX_MERCHANT_KEY_LENGTH);
  return capped === stripped
    ? capped
    : stripCompanySuffixes(capped.split(' ')).join(' ');
}

/** The merchant as written, tidied for display: whitespace collapsed and length capped. */
export function merchantDisplayName(name: string): string {
  return cut(name.trim().replace(/\s+/gu, ' '), MAX_MERCHANT_NAME_LENGTH);
}

export function isCategoryId(value: unknown): value is CategoryId {
  return (CATEGORY_IDS as readonly unknown[]).includes(value);
}

/** The category the user's rule gives this merchant, or null when no rule applies. */
export function matchCategory(
  merchant: string,
  rules: readonly CategoryRule[],
): CategoryId | null {
  const key = normaliseMerchant(merchant);
  if (key === '') {
    return null;
  }
  return rules.find(rule => rule.merchantKey === key)?.categoryId ?? null;
}

/** What the save screen offers for a merchant; see `ruleOfferFor`. */
export type RuleOffer =
  | { offer: false }
  | {
      offer: true;
      merchantName: string;
      /** The category the existing rule says, when this would change it. */
      replaces: CategoryId | null;
    };

/**
 * Whether to show "Always use <category> for <merchant>" when saving a spend,
 * and for which merchant.
 *
 * Offered when there's a real merchant and no rule already says exactly this:
 * - no rule for the merchant yet → offer to create one;
 * - a rule that says another category → offer to change it.
 *
 * The toggle always starts OFF, even after a correction. Overriding a rule for
 * one spend is common (medicine bought at the supermarket), and a toggle that
 * starts ON would change future spends unless the user notices and turns it
 * off — a silent change in practice. Rules are only ever created by an
 * explicit tap.
 */
export function ruleOfferFor(
  merchant: string,
  chosen: CategoryId,
  rules: readonly CategoryRule[],
): RuleOffer {
  const key = normaliseMerchant(merchant);
  if (key === '') {
    return { offer: false };
  }
  const existing = rules.find(rule => rule.merchantKey === key);
  if (existing?.categoryId === chosen) {
    return { offer: false };
  }
  return {
    offer: true,
    merchantName: merchantDisplayName(merchant),
    replaces: existing?.categoryId ?? null,
  };
}
