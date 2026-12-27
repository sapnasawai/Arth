import { csvCell, transactionsToCsv } from '../exportCsv';
import type { Account, Transaction } from '../types';

// Synthetic data only.
const ACCOUNTS: Account[] = [
  {
    id: 'bank',
    name: 'Test Savings ••0000',
    kind: 'bank',
    currency: 'INR',
    balance: 0,
  },
];
const label = (id: string) => (id === 'food' ? 'Food & dining' : id);

describe('csvCell', () => {
  it.each([
    ['plain', 'plain'],
    ['a,b', '"a,b"'],
    ['say "hi"', '"say ""hi"""'],
    ['line\nbreak', '"line\nbreak"'],
    ['=HYPERLINK("x")', '"\'=HYPERLINK(""x"")"'],
    ['+1', "'+1"],
    ['-2', "'-2"],
    ['@SUM(A1)', "'@SUM(A1)"],
  ])('%p → %p', (input, expected) => {
    expect(csvCell(input)).toBe(expected);
  });
});

describe('transactionsToCsv', () => {
  it('writes IST dates, exact amounts and names, oldest first', () => {
    const transactions: Transaction[] = [
      {
        id: '2',
        accountId: 'bank',
        currency: 'INR',
        kind: 'expense',
        amount: 1_250_50,
        categoryId: 'food',
        merchant: 'Test Cafe, Pune',
        occurredAt: '2026-12-01T19:00:00Z', // 2 Dec, 00:30 IST
      },
      {
        id: '1',
        accountId: 'bank',
        currency: 'INR',
        kind: 'income',
        amount: 50_000_00,
        source: 'Test Employer',
        occurredAt: '2026-12-01T06:00:00Z',
      },
      {
        id: '3',
        accountId: 'gone',
        currency: 'INR',
        kind: 'refund',
        amount: 5,
        categoryId: 'food',
        merchant: '=cmd',
        occurredAt: '2026-12-03T06:00:00Z',
      },
    ];
    expect(transactionsToCsv(transactions, ACCOUNTS, label as never)).toBe(
      [
        'Date (IST),Type,Amount (INR),Category,Description,Account',
        '2026-12-01,income,50000.00,,Test Employer,Test Savings ••0000',
        '2026-12-02,expense,1250.50,Food & dining,"Test Cafe, Pune",Test Savings ••0000',
        "2026-12-03,refund,0.05,Food & dining,'=cmd,",
        '',
      ].join('\r\n'),
    );
  });

  it('writes just the header when there is nothing', () => {
    expect(transactionsToCsv([], [], label as never)).toBe(
      'Date (IST),Type,Amount (INR),Category,Description,Account\r\n',
    );
  });
});
