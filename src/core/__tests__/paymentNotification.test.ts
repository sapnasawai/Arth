import {
  parsePaymentNotification,
  type RawNotification,
} from '../paymentNotification';

// SYNTHETIC notifications only. The phrasings are assumptions modelled on
// common payment-confirmation wording, NOT copies of real notifications; they
// will be replaced with owner-provided templates (fake values) per O14.
const GPAY = 'com.google.android.apps.nbu.paisa.user';
const AT = '2026-12-25T08:30:00Z';
const note = (
  text: string,
  title = 'Payment',
  packageName = GPAY,
): RawNotification => ({
  packageName,
  title,
  text,
  postedAt: AT,
});

describe('parsePaymentNotification — captures', () => {
  it.each([
    ['₹20 paid to Test Corner Cafe', 20_00, 'Test Corner Cafe'],
    ['You paid ₹1,250.50 to Test Grocer via UPI', 1_250_50, 'Test Grocer'],
    ['Rs. 99 sent to test.shop@okexample', 99_00, 'test.shop@okexample'],
    [
      'INR 450.00 debited for payment to Test Pharmacy.',
      450_00,
      'Test Pharmacy',
    ],
    ['Payment of ₹35 to Test Metro successful', 35_00, 'Test Metro'],
  ])('%p → %p paise, payee %p', (text, amount, payee) => {
    expect(parsePaymentNotification(note(text))).toEqual({
      sourcePackage: GPAY,
      amount,
      payee,
      postedAt: '2026-12-25T08:30:00.000Z', // normalised UTC
    });
  });

  it('keeps the amount when no payee can be found', () => {
    expect(
      parsePaymentNotification(note('₹60 paid successfully')),
    ).toMatchObject({
      amount: 60_00,
      payee: null,
    });
  });

  it('reads the title as well as the body', () => {
    expect(
      parsePaymentNotification(note('to Test Bakery', '₹45 paid')),
    ).toMatchObject({
      amount: 45_00,
      payee: 'Test Bakery',
    });
  });
});

describe('parsePaymentNotification — drops anything not clearly a completed spend', () => {
  it.each([
    ['incoming money', '₹500 received from Test Friend'],
    ['credit', '₹500 credited to your account'],
    ['refund', 'Refund of ₹299 paid to your account'],
    ['payment request', 'Test Friend requested ₹200. Pay now'],
    ['reminder', 'Reminder: ₹999 due to Test Telecom'],
    ['failure', 'Payment of ₹50 to Test Cafe failed'],
    ['pending', '₹50 payment to Test Cafe is pending'],
    ['cashback', 'You got ₹10 cashback on paid bill'],
    ['OTP', 'OTP for payment of ₹100 is 123456'],
    ['two amounts', '₹20 paid to Test Cafe. Balance ₹4,980'],
    ['no amount', 'Payment successful to Test Cafe'],
    ['no spend word', '₹20 at Test Cafe'],
    ['zero', '₹0 paid to Test Cafe'],
    ['over ₹1 crore', '₹1,00,00,001 paid to Test Cafe'],
    ['redacted/empty', ''],
  ])('%s', (_label, text) => {
    expect(parsePaymentNotification(note(text))).toBeNull();
  });

  it('ignores apps that are not on the allow-list', () => {
    expect(
      parsePaymentNotification(
        note('₹20 paid to Test Cafe', 'Payment', 'com.example.chat'),
      ),
    ).toBeNull();
  });

  it('rejects an invalid timestamp', () => {
    expect(
      parsePaymentNotification({
        ...note('₹20 paid to Test Cafe'),
        postedAt: 'later',
      }),
    ).toBeNull();
  });

  it('strips odd characters from the payee and caps its length', () => {
    const parsed = parsePaymentNotification(
      note(`₹20 paid to Test\u0007 Cafe${' Long'.repeat(30)}`),
    );
    expect(parsed?.payee).not.toContain('\u0007');
    expect(parsed?.payee?.length).toBeLessThanOrEqual(60);
  });
});

describe('parsePaymentNotification — amounts (financial review)', () => {
  it.each([
    ['₹1,00,000 paid to Test Builder', 1_00_000_00], // Indian grouping
    ['₹1,000,000 paid to Test Builder', 10_00_000_00], // Western grouping
    ['₹1 paid to Test Stall', 1_00],
    ['₹1.5 paid to Test Stall', 1_50], // one decimal
    ['Rs 99 paid to Test Shop', 99_00], // "Rs" without a dot
    ['₹1,00,00,000 paid to Test Builder', 1_00_00_000_00], // exactly ₹1 crore
  ])('%p → %p paise', (text, amount) => {
    expect(parsePaymentNotification(note(text))?.amount).toBe(amount);
  });

  it.each([
    ['k multiplier', 'Paid ₹1.5k to Test Shop'],
    ['lakh multiplier', 'Paid ₹5 lakh to Test Builder'],
    ['three decimals', 'Paid ₹12.345 to Test Shop'],
    ['comma as decimal', '₹10,00 paid to Test Shop'],
    ['broken grouping', '₹1,0,0 paid to Test Shop'],
    ['double comma', '₹1,,000 paid to Test Shop'],
  ])('refuses a %s rather than misreading it', (_label, text) => {
    expect(parsePaymentNotification(note(text))).toBeNull();
  });
});

describe('parsePaymentNotification — payments that did not (yet) happen', () => {
  it.each([
    'Payment of ₹500 to Test Cafe could not be completed',
    "Payment of ₹500 to Test Cafe couldn't be completed",
    'Payment of ₹500 to Test Cafe was unsuccessful',
    '₹500 debited for Test Cafe has been reversed',
    'Payment of ₹200 to Test Cab cancelled',
    'Your UPI AutoPay of ₹199 for Test OTT will be debited on 27 Dec',
    'Mandate of ₹199 for Test OTT scheduled',
    'Payment of ₹50 to Test Cafe is under process',
    'Payment of ₹50 to Test Cafe initiated',
  ])('%p', text => {
    expect(parsePaymentNotification(note(text))).toBeNull();
  });
});

describe('parsePaymentNotification — own-account transfers are not spends (F1)', () => {
  it.each([
    'Paid ₹5,000 to Test Bank Credit Card',
    '₹5,000 paid towards card bill',
    '₹2,000 sent to Self A/c XXXX0000',
    '₹500 added money to Paytm wallet',
    '₹2,000 withdrawn at ATM',
  ])('%p', text => {
    expect(parsePaymentNotification(note(text))).toBeNull();
  });
});

describe('parsePaymentNotification — time', () => {
  const at = (postedAt: string) =>
    parsePaymentNotification({ ...note('₹20 paid to Test Cafe'), postedAt });

  it('normalises any offset to UTC', () => {
    expect(at('2026-12-25T10:00:00+05:30')?.postedAt).toBe(
      '2026-12-25T04:30:00.000Z',
    );
  });

  it.each([
    ['no offset (ambiguous)', '2026-12-25T10:00:00'],
    ['not ISO', 'Dec 25 2026'],
  ])('rejects %s', (_label, postedAt) => {
    expect(at(postedAt)).toBeNull();
  });
});

describe('parsePaymentNotification — security review', () => {
  it.each([
    ['chat message', 'Test Friend', 'I paid ₹5,000 to Test Person'],
    [
      'chat message (says)',
      'Test Friend',
      'Test Friend says: sent ₹500 to Test Shop',
    ],
    [
      'collect request',
      'Payment request',
      'Sent Shop is asking for ₹500. Pay now',
    ],
  ])('drops a %s', (_label, title, text) => {
    expect(parsePaymentNotification(note(text, title))).toBeNull();
  });

  it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty'])(
    'rejects the prototype key %p as a package name',
    pkg => {
      expect(
        parsePaymentNotification(note('₹20 paid to Test Cafe', 'Payment', pkg)),
      ).toBeNull();
    },
  );

  it('rejects malformed bridge input instead of throwing', () => {
    const bad = [
      null,
      {
        packageName: GPAY,
        title: null,
        text: '₹20 paid to Test Cafe',
        postedAt: AT,
      },
      { packageName: GPAY, title: 'Payment', text: 20, postedAt: AT },
    ];
    for (const item of bad) {
      expect(
        parsePaymentNotification(item as unknown as RawNotification),
      ).toBeNull();
    }
  });

  it('rejects over-long fields before processing them', () => {
    expect(
      parsePaymentNotification(note('₹20 paid to Test Cafe' + ' '.repeat(600))),
    ).toBeNull();
  });

  it('stops the payee before a transaction reference', () => {
    expect(
      parsePaymentNotification(
        note('Paid ₹20 to Test Shop Transaction ID 0000'),
      )?.payee,
    ).toBe('Test Shop');
  });

  it('keeps Indic vowel signs in payee names', () => {
    expect(
      parsePaymentNotification(note('₹20 paid to टेस्ट दुकान'))?.payee,
    ).toBe('टेस्ट दुकान');
  });
});

describe('parsePaymentNotification — adb test source', () => {
  const fromShell = note(
    '₹20 paid to Test Cafe',
    'Payment',
    'com.android.shell',
  );

  it('is rejected by default (release builds)', () => {
    expect(parsePaymentNotification(fromShell)).toBeNull();
  });

  it('is accepted only when the caller opts in (development builds)', () => {
    expect(
      parsePaymentNotification(fromShell, { allowTestSource: true }),
    ).toMatchObject({ sourcePackage: 'com.android.shell', amount: 20_00 });
  });
});
