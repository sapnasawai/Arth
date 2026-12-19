import {
  buildUpiPaymentUrl,
  categoryFromMcc,
  crc16,
  parseUpiQr,
  type UpiPayee,
} from '../upi';

// Synthetic payees only — `example` handles, never real merchants.
const tlv = (tag: string, value: string) =>
  `${tag}${String(value.length).padStart(2, '0')}${value}`;

function bharatQr(fields: string): string {
  const body = tlv('00', '01') + fields + '6304';
  return body + crc16(body);
}

describe('crc16', () => {
  it('matches the standard CRC-16/CCITT-FALSE check value', () => {
    expect(crc16('123456789')).toBe('29B1');
  });
});

describe('parseUpiQr — upi:// links', () => {
  it('reads payee, name, merchant code, amount and note', () => {
    expect(
      parseUpiQr(
        'upi://pay?pa=test.cafe@okexample&pn=Test%20Corner%20Cafe&mc=5812&am=120.50&cu=INR&tn=Chai+and+snacks',
      ),
    ).toEqual({
      vpa: 'test.cafe@okexample',
      name: 'Test Corner Cafe',
      mcc: '5812',
      amount: 120_50,
      note: 'Chai and snacks',
      passThroughUrl: null,
    });
  });

  it('accepts a static sticker without amount, any case scheme', () => {
    expect(parseUpiQr('UPI://pay?pa=shop@example')).toMatchObject({
      vpa: 'shop@example',
      name: null,
      amount: null,
    });
  });

  it('keeps a signed fixed-amount link to pass on unchanged', () => {
    const link =
      'upi://pay?pa=bill@example&pn=Test%20Biller&am=499.00&sign=ABCDEF';
    expect(parseUpiQr(link)?.passThroughUrl).toBe(link);
  });

  it.each([
    ['not UPI', 'https://example.com/pay?pa=x@y'],
    ['missing address', 'upi://pay?pn=Nobody'],
    ['invalid address', 'upi://pay?pa=no-at-sign'],
    ['foreign currency', 'upi://pay?pa=shop@example&cu=USD'],
    ['empty', '   '],
    ['too long', 'upi://pay?pa=shop@example&pn=' + 'x'.repeat(3000)],
  ])('rejects %s', (_label, text) => {
    expect(parseUpiQr(text)).toBeNull();
  });

  it('ignores bad amounts and merchant codes instead of trusting them', () => {
    expect(parseUpiQr('upi://pay?pa=shop@example&am=-5&mc=12')).toMatchObject({
      amount: null,
      mcc: null,
    });
    expect(parseUpiQr('upi://pay?pa=shop@example&am=1.234')?.amount).toBeNull();
  });

  it('cleans names: control characters stripped, length capped, bad escapes survived', () => {
    const payee = parseUpiQr(
      `upi://pay?pa=shop@example&pn=Test%0A%0AShop${'%20Long'.repeat(20)}`,
    );
    expect(payee?.name).not.toMatch(/\n/);
    expect(payee?.name?.length).toBeLessThanOrEqual(60);
    expect(parseUpiQr('upi://pay?pa=shop@example&pn=%E0%A4')?.name).toBeNull();
  });
});

describe('parseUpiQr — BharatQR (EMVCo)', () => {
  const upiTemplate = tlv(
    '26',
    tlv('00', 'A000000677010111') + tlv('01', 'test.grocer@okexample'),
  );
  const valid = bharatQr(
    upiTemplate +
      tlv('52', '5411') +
      tlv('53', '356') +
      tlv('54', '250.00') +
      tlv('58', 'IN') +
      tlv('59', 'Test Grocer'),
  );

  it('reads the UPI address, merchant code, amount and name', () => {
    expect(parseUpiQr(valid)).toEqual({
      vpa: 'test.grocer@okexample',
      name: 'Test Grocer',
      mcc: '5411',
      amount: 250_00,
      note: null,
      passThroughUrl: null,
    });
  });

  it('rejects a code whose checksum does not match (tampered or misread)', () => {
    const tampered = valid.replace('250.00', '950.00');
    expect(parseUpiQr(tampered)).toBeNull();
  });

  it('rejects card-only BharatQR (no UPI address) and non-rupee codes', () => {
    expect(
      parseUpiQr(bharatQr(tlv('52', '5411') + tlv('59', 'Card Only'))),
    ).toBeNull();
    expect(parseUpiQr(bharatQr(upiTemplate + tlv('53', '840')))).toBeNull();
  });
});

describe('buildUpiPaymentUrl', () => {
  const payee: UpiPayee = {
    vpa: 'test.cafe@okexample',
    name: 'Test Café & Bakery',
    mcc: '5812',
    amount: null,
    note: null,
    passThroughUrl: null,
  };

  it('builds an encoded upi:// link with amount, reference and INR', () => {
    expect(
      buildUpiPaymentUrl({ payee, amount: 20_00, reference: 'ARTH-123' }),
    ).toBe(
      'upi://pay?pa=test.cafe%40okexample&pn=Test%20Caf%C3%A9%20%26%20Bakery&mc=5812&tr=ARTH-123&am=20.00&cu=INR',
    );
  });

  it('round-trips through the parser', () => {
    const url = buildUpiPaymentUrl({
      payee,
      amount: 1_234_50,
      reference: 'r1',
    });
    expect(parseUpiQr(url)).toMatchObject({
      vpa: payee.vpa,
      name: payee.name,
      amount: 1_234_50,
    });
  });

  it('passes a signed fixed-amount link through unchanged', () => {
    const signed = {
      ...payee,
      amount: 499_00,
      passThroughUrl: 'upi://pay?pa=x@y&am=499.00&sign=S',
    };
    expect(
      buildUpiPaymentUrl({ payee: signed, amount: 499_00, reference: 'r' }),
    ).toBe(signed.passThroughUrl);
  });
});

describe('categoryFromMcc', () => {
  it.each([
    ['5411', 'groceries'],
    ['5812', 'food'],
    ['5541', 'transport'], // fuel — inside the retail range, so order matters
    ['4121', 'transport'],
    ['5912', 'health'], // pharmacy — also inside the retail range
    ['4814', 'bills'],
    ['7832', 'entertainment'],
    ['6513', 'rent'],
    ['5651', 'shopping'],
    ['9999', null],
    [null, null],
  ])('maps %p to %p', (mcc, category) => {
    expect(categoryFromMcc(mcc)).toBe(category);
  });
});
