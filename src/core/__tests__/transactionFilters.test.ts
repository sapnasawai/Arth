import {
  NO_FILTER,
  filterTransactions,
  filterableMonths,
  isFiltered,
  spendCategoriesIn,
  type TransactionFilter,
} from '../transactionFilters';
import type { ListEntry } from '../transactionsByDay';
import type { TransferListItem } from '../transfers';
import type { CategoryId, Transaction } from '../types';

let n = 0;
const spend = (
  occurredAt: string,
  categoryId: CategoryId = 'food',
  kind: 'expense' | 'refund' = 'expense',
  amount = 100_00,
): Transaction => ({
  id: `t${n++}`,
  accountId: 'a',
  currency: 'INR',
  kind,
  amount,
  occurredAt,
  categoryId,
  merchant: 'Test Merchant',
});
const income = (occurredAt: string, amount = 50_000_00): Transaction => ({
  id: `t${n++}`,
  accountId: 'a',
  currency: 'INR',
  kind: 'income',
  amount,
  occurredAt,
  source: 'Test Employer',
});

const NOW = '2026-12-12T08:30:00Z'; // 12 Dec, 14:00 IST

const chai = spend('2026-12-10T06:00:00Z', 'food');
const cab = spend('2026-12-09T06:00:00Z', 'transport');
const refund = spend('2026-12-08T06:00:00Z', 'shopping', 'refund');
const salary = income('2026-12-01T04:00:00Z');
// 00:30 IST on 1 Dec is still 30 Nov in UTC; it belongs to December.
const earlyDecember = spend('2026-11-30T19:00:00Z', 'food');
// 23:59 IST on 30 Nov.
const lateNovember = spend('2026-11-30T18:29:00Z', 'groceries');
const ALL = [chai, cab, refund, salary, earlyDecember, lateNovember];

const f = (filter: Partial<TransactionFilter>): TransactionFilter => ({
  ...NO_FILTER,
  ...filter,
});

describe('filterTransactions', () => {
  it('returns everything, in order, with no filter', () => {
    expect(filterTransactions(ALL, NO_FILTER)).toEqual(ALL);
    expect(filterTransactions([], NO_FILTER)).toEqual([]);
  });

  it('Income keeps only income', () => {
    expect(filterTransactions(ALL, f({ kind: { kind: 'income' } }))).toEqual([
      salary,
    ]);
  });

  it('Spends keeps expenses and refunds, never income', () => {
    expect(
      filterTransactions(
        ALL,
        f({ kind: { kind: 'spends', categoryId: null } }),
      ),
    ).toEqual([chai, cab, refund, earlyDecember, lateNovember]);
  });

  it('a category narrows spends, including refunds in it', () => {
    const spends = (categoryId: CategoryId) =>
      filterTransactions(ALL, f({ kind: { kind: 'spends', categoryId } }));
    expect(spends('food')).toEqual([chai, earlyDecember]);
    expect(spends('shopping')).toEqual([refund]);
    expect(spends('rent')).toEqual([]);
  });

  it('months follow the IST calendar at the boundary', () => {
    expect(filterTransactions(ALL, f({ month: '2026-11' }))).toEqual([
      lateNovember,
    ]);
    expect(filterTransactions(ALL, f({ month: '2026-12' }))).toEqual([
      chai,
      cab,
      refund,
      salary,
      earlyDecember,
    ]);
    expect(filterTransactions(ALL, f({ month: '2025-12' }))).toEqual([]);
  });

  it('combines kind, category and month', () => {
    expect(
      filterTransactions(
        ALL,
        f({ kind: { kind: 'spends', categoryId: 'food' }, month: '2026-12' }),
      ),
    ).toEqual([chai, earlyDecember]);
    expect(
      filterTransactions(
        ALL,
        f({ kind: { kind: 'income' }, month: '2026-11' }),
      ),
    ).toEqual([]);
  });

  it('is not affected by amounts: ₹0.01 and ₹1 crore both pass through', () => {
    const tiny = spend('2026-12-05T06:00:00Z', 'food', 'expense', 1);
    const huge = income('2026-12-05T06:00:00Z', 1_00_00_000_00);
    expect(filterTransactions([tiny, huge], f({ month: '2026-12' }))).toEqual([
      tiny,
      huge,
    ]);
  });

  it('does not change the input', () => {
    const input = [...ALL];
    filterTransactions(input, f({ kind: { kind: 'income' } }));
    expect(input).toEqual(ALL);
  });
});

describe('isFiltered', () => {
  it('is false only for All and All time', () => {
    expect(isFiltered(NO_FILTER)).toBe(false);
    expect(isFiltered(f({ month: '2026-12' }))).toBe(true);
    expect(isFiltered(f({ kind: { kind: 'income' } }))).toBe(true);
    expect(isFiltered(f({ kind: { kind: 'spends', categoryId: null } }))).toBe(
      true,
    );
  });
});

describe('filterableMonths', () => {
  it('always offers the current IST month, even with no data', () => {
    expect(filterableMonths([], NOW)).toEqual(['2026-12']);
    // 00:30 IST on 1 Jan 2027 is still 31 Dec in UTC.
    expect(filterableMonths([], '2026-12-31T19:00:00Z')).toEqual(['2027-01']);
  });

  it('adds earlier months with data, newest first, without duplicates or gaps filled', () => {
    const txs = [
      ...ALL,
      spend('2026-09-15T06:00:00Z'),
      spend('2026-09-16T06:00:00Z'),
      spend('2025-12-31T18:29:00Z'), // 23:59 IST on 31 Dec 2025
    ];
    expect(filterableMonths(txs, NOW)).toEqual([
      '2026-12',
      '2026-11',
      '2026-09',
      '2025-12',
    ]);
  });

  it('ignores future-dated transactions', () => {
    expect(filterableMonths([spend('2027-02-01T06:00:00Z')], NOW)).toEqual([
      '2026-12',
    ]);
  });
});

describe('spendCategoriesIn', () => {
  it('lists categories used by spends or refunds, in app order', () => {
    expect(spendCategoriesIn(ALL)).toEqual([
      'food',
      'groceries',
      'transport',
      'shopping',
    ]);
  });

  it('is empty with only income or nothing', () => {
    expect(spendCategoriesIn([salary])).toEqual([]);
    expect(spendCategoriesIn([])).toEqual([]);
  });
});

describe('transfers (F1)', () => {
  const atm: TransferListItem = {
    id: 'x1',
    kind: 'transfer',
    fromAccountId: 'bank',
    toAccountId: 'cash',
    currency: 'INR',
    amount: 2_000_00,
    occurredAt: '2026-12-11T06:00:00Z',
    note: null,
    fromName: 'Test Savings',
    toName: 'Test Cash',
  };
  const october: TransferListItem = {
    ...atm,
    id: 'x2',
    occurredAt: '2026-10-05T06:00:00Z',
  };
  const entries: ListEntry[] = [atm, ...ALL];

  it('show under All, and with a month', () => {
    expect(filterTransactions(entries, NO_FILTER)).toContain(atm);
    expect(filterTransactions(entries, f({ month: '2026-12' }))).toContain(atm);
  });

  it('never show under Spends (any category) or Income', () => {
    expect(
      filterTransactions(entries, f({ kind: { kind: 'income' } })),
    ).not.toContain(atm);
    expect(
      filterTransactions(
        entries,
        f({ kind: { kind: 'spends', categoryId: null } }),
      ),
    ).not.toContain(atm);
  });

  it('add no spend category, but do add a filter month', () => {
    expect(spendCategoriesIn([atm])).toEqual([]);
    expect(filterableMonths([october], NOW)).toEqual(['2026-12', '2026-10']);
  });
});
