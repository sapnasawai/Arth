import { csvCell, transactionsToCsv } from '../exportCsv';
import type { TransferListItem } from '../transfers';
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

describe('transactionsToCsv with transfers', () => {
  const card = (iso: string, amount: number, note: string | null) =>
    ({
      id: iso,
      kind: 'transfer',
      fromAccountId: 'bank',
      toAccountId: 'card',
      currency: 'INR',
      amount,
      occurredAt: iso,
      note,
      fromName: 'Test Savings ••0000',
      toName: 'Test Card',
    } satisfies TransferListItem);

  it('interleaves transfers by date with type "transfer" and From → To', () => {
    const spend: Transaction = {
      id: 's',
      accountId: 'bank',
      currency: 'INR',
      kind: 'expense',
      amount: 20_00,
      categoryId: 'food',
      merchant: 'Test Chai',
      occurredAt: '2026-12-10T06:00:00Z',
    };
    const csv = transactionsToCsv([spend], ACCOUNTS, label as never, [
      card('2026-12-11T19:00:00Z', 12_000_05, 'Card bill'), // 00:30 IST 12 Dec
      card('2026-12-01T06:00:00Z', 1, null),
    ]);
    expect(csv.trimEnd().split('\r\n')).toEqual([
      'Date (IST),Type,Amount (INR),Category,Description,Account',
      '2026-12-01,transfer,0.01,,,Test Savings ••0000 → Test Card',
      '2026-12-10,expense,20.00,Food & dining,Test Chai,Test Savings ••0000',
      '2026-12-12,transfer,12000.05,,Card bill,Test Savings ••0000 → Test Card',
    ]);
  });

  it('guards a transfer note against CSV injection', () => {
    const csv = transactionsToCsv([], [], label as never, [
      card('2026-12-01T06:00:00Z', 100, '=HYPERLINK("x")'),
    ]);
    expect(csv).toContain(',"\'=HYPERLINK(""x"")",');
  });
});
