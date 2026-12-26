import {
  MAX_MERCHANT_KEY_LENGTH,
  MAX_MERCHANT_NAME_LENGTH,
  isCategoryId,
  matchCategory,
  merchantDisplayName,
  normaliseMerchant,
  ruleOfferFor,
  type CategoryRule,
} from '../categoryRules';

// Synthetic merchants only.
const RULES: CategoryRule[] = [
  { merchantKey: 'test cafe', merchantName: 'Test Cafe', categoryId: 'food' },
  {
    merchantKey: 'test mart',
    merchantName: 'Test Mart',
    categoryId: 'groceries',
  },
  { merchantKey: 'चाय वाला', merchantName: 'चाय वाला', categoryId: 'food' },
];

describe('normaliseMerchant', () => {
  it.each([
    ['Test Cafe', 'test cafe'],
    ['  TEST   cafe  ', 'test cafe'],
    ['Test\tCafe\n', 'test cafe'],
    ['Test-Cafe', 'test cafe'],
    ['Test.Cafe!', 'test cafe'],
    ["Test's Cafe", 'tests cafe'],
    ['Test’s Cafe', 'tests cafe'],
    ['Tea & Co', 'tea co'],
    ['Test Mart 24x7', 'test mart 24x7'],
    ['testmerchant@okbank', 'testmerchant okbank'],
  ])('%j → %j', (input, expected) => {
    expect(normaliseMerchant(input)).toBe(expected);
  });

  it.each([
    ['Test Mart Pvt. Ltd.', 'test mart'],
    ['Test Mart Private Limited', 'test mart'],
    ['Test Mart Ltd', 'test mart'],
    ['Test Mart LLP', 'test mart'],
    ['Test Mart, Inc.', 'test mart'],
    ['Test Mart Pvt', 'test mart'],
  ])('drops a trailing company form: %j → %j', (input, expected) => {
    expect(normaliseMerchant(input)).toBe(expected);
  });

  it('strips company forms only at the end', () => {
    expect(normaliseMerchant('Limited Edition Store')).toBe(
      'limited edition store',
    );
    expect(normaliseMerchant('Test Ltd Mart')).toBe('test ltd mart');
    // Words that can tell two shops apart are kept.
    expect(normaliseMerchant('Test Mart India Store')).toBe(
      'test mart india store',
    );
  });

  it('never strips a company form down to nothing', () => {
    expect(normaliseMerchant('Limited')).toBe('limited');
    expect(normaliseMerchant('Pvt Ltd')).toBe('pvt ltd');
    expect(normaliseMerchant('Ltd Ltd')).toBe('ltd');
  });

  it('strips a company form left at the end by the length cut', () => {
    const name = `${'a'.repeat(MAX_MERCHANT_KEY_LENGTH - 4)} ltd test mart`;
    expect(normaliseMerchant(name)).toBe(
      'a'.repeat(MAX_MERCHANT_KEY_LENGTH - 4),
    );
  });

  it('returns an empty key for empty, blank or punctuation-only names', () => {
    expect(normaliseMerchant('')).toBe('');
    expect(normaliseMerchant('   \t\n ')).toBe('');
    expect(normaliseMerchant('.-!?&')).toBe('');
  });

  it('leaves Hindi/Devanagari names unchanged except whitespace', () => {
    expect(normaliseMerchant('चाय वाला')).toBe('चाय वाला');
    expect(normaliseMerchant('  चाय   वाला ')).toBe('चाय वाला');
    // Vowel signs and the virama are combining marks and must be kept.
    expect(normaliseMerchant('किराना स्टोर')).toBe('किराना स्टोर');
  });

  it('treats composed and decomposed accents, and full-width letters, alike', () => {
    expect(normaliseMerchant('Café')).toBe(normaliseMerchant('Café'));
    expect(normaliseMerchant('ＴＥＳＴ Ｃａｆｅ')).toBe('test cafe');
  });

  it('caps very long names by code point without splitting emoji', () => {
    const long = 'Test Cafe '.repeat(50);
    const key = normaliseMerchant(long);
    expect(Array.from(key).length).toBeLessThanOrEqual(MAX_MERCHANT_KEY_LENGTH);
    expect(key.startsWith('test cafe test cafe')).toBe(true);
    expect(key.endsWith(' ')).toBe(false);

    const emoji = '😀'.repeat(MAX_MERCHANT_KEY_LENGTH + 5);
    // Emoji are symbols, so they become spaces and leave nothing.
    expect(normaliseMerchant(emoji)).toBe('');
    const devanagari = 'क'.repeat(MAX_MERCHANT_KEY_LENGTH + 5);
    expect(Array.from(normaliseMerchant(devanagari))).toHaveLength(
      MAX_MERCHANT_KEY_LENGTH,
    );
  });

  it.each([
    ['Test Mart Pvt Limited', 'test mart'],
    ['Test Mart Private Ltd', 'test mart'],
    ['Test Mart Pvt. Ltd. LLP', 'test mart'],
    ['Test Mart Ltd Ltd', 'test mart'],
    ['Test Mart Inc Pvt Ltd', 'test mart'],
  ])('strips stacked company forms: %j → %j', (input, expected) => {
    expect(normaliseMerchant(input)).toBe(expected);
  });

  // Stored keys must be fixed points: rowToRule rejects one that isn't, so a
  // rule saved under a non-idempotent key would silently never apply.
  describe('is idempotent: n(n(x)) === n(x)', () => {
    const forms = ['ltd', 'pvt', 'inc', 'llp', 'limited', 'pvt ltd'];
    const boundary: string[] = [];
    // Names whose 100-character cut lands on, inside or just after a form.
    for (let len = MAX_MERCHANT_KEY_LENGTH - 12; len <= 102; len++) {
      for (const form of forms) {
        const head = 'a'.repeat(Math.max(1, len - form.length - 1));
        boundary.push(`${head} ${form}`, `${head} ${form} test mart`);
        boundary.push(`${'ab '.repeat(Math.ceil(len / 3))}${form}`);
      }
    }
    const inputs = [
      'Test Mart Pvt. Ltd.',
      'Test Mart Pvt Limited',
      'Test Mart Private Ltd',
      'Pvt Ltd',
      'Ltd Ltd',
      'Pvt Ltd Ltd',
      'Limited Limited Limited',
      'Inc',
      '  चाय  वाला ',
      "D'Test Cafe",
      'ＴＥＳＴ Ｃａｆｅ Ｌｔｄ',
      'Cafe\u0301 Ltd',
      'İstanbul Test Kebab',
      'ß Test Store',
      '😀 Test 😀 Cafe 😀',
      'Test Cafe '.repeat(50),
      `${'क'.repeat(99)} ltd`,
      '',
      '   ',
      ...boundary,
    ];
    it.each(inputs.map(x => [x]))('%j', input => {
      const once = normaliseMerchant(input);
      expect(normaliseMerchant(once)).toBe(once);
      expect(Array.from(once).length).toBeLessThanOrEqual(
        MAX_MERCHANT_KEY_LENGTH,
      );
      expect(once).toBe(once.trim());
    });
  });
});

describe('merchantDisplayName', () => {
  it('collapses whitespace but keeps case and punctuation', () => {
    expect(merchantDisplayName('  Test   Cafe, Pune ')).toBe('Test Cafe, Pune');
  });

  it('caps the length without splitting a surrogate pair', () => {
    const name = `${'A'.repeat(MAX_MERCHANT_NAME_LENGTH - 1)}😀😀`;
    const shown = merchantDisplayName(name);
    expect(Array.from(shown)).toHaveLength(MAX_MERCHANT_NAME_LENGTH);
    expect(shown.endsWith('😀')).toBe(true);
  });
});

describe('matchCategory', () => {
  it('matches the normalised merchant exactly', () => {
    expect(matchCategory('Test Cafe', RULES)).toBe('food');
    expect(matchCategory('  test   CAFE. ', RULES)).toBe('food');
    expect(matchCategory('Test Mart Pvt Ltd', RULES)).toBe('groceries');
    expect(matchCategory('चाय  वाला', RULES)).toBe('food');
  });

  it('does no partial or fuzzy matching', () => {
    expect(matchCategory('Test Caf', RULES)).toBeNull();
    expect(matchCategory('Test Cafe Pune', RULES)).toBeNull();
    expect(matchCategory('The Test Cafe', RULES)).toBeNull();
  });

  it('returns null for an empty merchant or no rules', () => {
    expect(matchCategory('', RULES)).toBeNull();
    expect(matchCategory('   ', RULES)).toBeNull();
    expect(matchCategory('Test Cafe', [])).toBeNull();
  });
});

describe('ruleOfferFor', () => {
  it('offers to create a rule for a merchant without one', () => {
    expect(ruleOfferFor(' Test  Bakery ', 'food', RULES)).toEqual({
      offer: true,
      merchantName: 'Test Bakery',
      replaces: null,
    });
  });

  it('offers to change a rule the user overrode', () => {
    expect(ruleOfferFor('Test Mart', 'health', RULES)).toEqual({
      offer: true,
      merchantName: 'Test Mart',
      replaces: 'groceries',
    });
  });

  it('offers nothing when the rule already says this category', () => {
    expect(ruleOfferFor('TEST MART', 'groceries', RULES)).toEqual({
      offer: false,
    });
  });

  it('offers nothing without a usable merchant', () => {
    expect(ruleOfferFor('', 'food', RULES)).toEqual({ offer: false });
    expect(ruleOfferFor(' - ', 'food', RULES)).toEqual({ offer: false });
  });
});

describe('isCategoryId', () => {
  it('accepts only known categories', () => {
    expect(isCategoryId('food')).toBe(true);
    expect(isCategoryId('Food')).toBe(false);
    expect(isCategoryId(null)).toBe(false);
    expect(isCategoryId(3)).toBe(false);
  });
});
