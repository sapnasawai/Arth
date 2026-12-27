import {
  categoryBreakdown,
  monthlyTotals,
  recentTransactions,
  spendByMonth,
  summariseBalances,
} from '../summaries';
import type { Account, CategoryId, Transaction } from '../types';

// Synthetic fixtures only — obviously fake names and masked numbers.
const account = (
  id: string,
  kind: Account['kind'],
  balance: number,
): Account => ({
  id,
  name: `Test ${kind} XXXX0000`,
  kind,
  currency: 'INR',
  balance,
});

let nextId = 0;
const spending =
  (kind: 'expense' | 'refund') =>
  (
    amount: number,
    occurredAt: string,
    categoryId: CategoryId = 'food',
  ): Transaction => ({
    id: `tx-${nextId++}`,
    accountId: 'acc-1',
    currency: 'INR',
    kind,
    amount,
    occurredAt,
    categoryId,
    merchant: 'Test Merchant',
  });
const expense = spending('expense');
const refund = spending('refund');
const income = (amount: number, occurredAt: string): Transaction => ({
  id: `tx-${nextId++}`,
  accountId: 'acc-1',
  currency: 'INR',
  kind: 'income',
  amount,
  occurredAt,
  source: 'Test Employer',
});

describe('summariseBalances', () => {
  it('adds bank, cash and wallet, and keeps card dues separate', () => {
    const accounts = [
      account('a', 'bank', 1_00_000_00),
      account('b', 'cash', 2_000_00),
      account('c', 'wallet', 500_00),
      account('d', 'credit_card', 15_000_00),
    ];
    expect(summariseBalances(accounts)).toEqual({
      available: 1_02_500_00,
      creditCardDue: 15_000_00,
      creditCardCredit: 0,
    });
  });

  it('returns zeros for no accounts', () => {
    expect(summariseBalances([])).toEqual({
      available: 0,
      creditCardDue: 0,
      creditCardCredit: 0,
    });
  });

  it('never lets a card in credit hide what another card owes', () => {
    const accounts = [
      account('a', 'credit_card', 2_000_00),
      account('b', 'credit_card', -3_000_00), // overpaid: ₹3,000 credit
      account('c', 'credit_card', 0),
      account('d', 'bank', 10_000_00),
    ];
    expect(summariseBalances(accounts)).toEqual({
      available: 10_000_00,
      creditCardDue: 2_000_00,
      creditCardCredit: 3_000_00,
    });
  });
});

describe('monthlyTotals', () => {
  it('sums income and net expenses for the IST month only', () => {
    const txs = [
      income(80_000_00, '2026-11-01T04:00:00Z'),
      expense(1_200_00, '2026-11-05T10:00:00Z'),
      refund(200_00, '2026-11-06T10:00:00Z'),
      expense(999_00, '2026-10-31T18:29:59Z'), // 31 Oct 23:59 IST — October
      expense(500_00, '2026-10-31T18:30:00Z'), // 1 Nov 00:00 IST — November
    ];
    expect(monthlyTotals(txs, '2026-11')).toEqual({
      income: 80_000_00,
      expenses: 1_500_00,
    });
    expect(monthlyTotals(txs, '2026-10')).toEqual({
      income: 0,
      expenses: 999_00,
    });
  });
});

describe('categoryBreakdown', () => {
  it('nets refunds, drops categories at ₹0 or below, and sorts largest first', () => {
    const txs = [
      expense(3_000_00, '2026-11-02T10:00:00Z', 'groceries'),
      expense(1_000_00, '2026-11-03T10:00:00Z', 'transport'),
      expense(1_000_00, '2026-11-03T11:00:00Z', 'health'),
      expense(800_00, '2026-11-04T10:00:00Z', 'shopping'),
      refund(800_00, '2026-11-08T10:00:00Z', 'shopping'),
      income(50_000_00, '2026-11-01T04:00:00Z'),
      expense(9_999_00, '2026-10-15T10:00:00Z', 'rent'), // other month
    ];
    expect(categoryBreakdown(txs, '2026-11')).toEqual([
      { categoryId: 'groceries', amount: 3_000_00 },
      // Equal amounts are ordered by id so the UI never reshuffles.
      { categoryId: 'health', amount: 1_000_00 },
      { categoryId: 'transport', amount: 1_000_00 },
    ]);
  });
});

describe('spendByMonth', () => {
  it('returns one entry per requested month, including empty ones', () => {
    const txs = [
      expense(700_00, '2026-10-10T10:00:00Z'),
      expense(300_00, '2026-11-10T10:00:00Z'),
    ];
    expect(spendByMonth(txs, ['2026-09', '2026-10', '2026-11'])).toEqual([
      { month: '2026-09', expenses: 0 },
      { month: '2026-10', expenses: 700_00 },
      { month: '2026-11', expenses: 300_00 },
    ]);
  });
});

describe('recentTransactions', () => {
  it('sorts by actual instant, even with mixed offsets, and applies the limit', () => {
    const early = expense(1, '2026-11-10T10:00:00+05:30'); // 04:30 UTC
    const late = expense(2, '2026-11-10T05:00:00Z');
    const oldest = expense(3, '2026-11-09T05:00:00Z');
    expect(recentTransactions([oldest, early, late], 2)).toEqual([late, early]);
  });

  it('does not mutate the input', () => {
    const txs = [
      expense(1, '2026-11-01T00:00:00Z'),
      expense(2, '2026-11-02T00:00:00Z'),
    ];
    const copy = [...txs];
    recentTransactions(txs, 5);
    expect(txs).toEqual(copy);
  });
});
