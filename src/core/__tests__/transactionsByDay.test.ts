import { dayKeyOf, formatDayHeading } from '../dates';
import {
  groupByDay,
  searchTransactions,
  type ListEntry,
} from '../transactionsByDay';
import type { TransferListItem } from '../transfers';
import type { CategoryId, Transaction } from '../types';

const NOW = '2026-12-12T08:30:00Z'; // Sat 12 Dec, 14:00 IST

let n = 0;
const spend = (
  kind: 'expense' | 'refund',
  amount: number,
  occurredAt: string,
  merchant = 'Test Merchant',
  categoryId: CategoryId = 'food',
): Transaction => ({
  id: `t${n++}`,
  accountId: 'a',
  currency: 'INR',
  kind,
  amount,
  occurredAt,
  categoryId,
  merchant,
});
const income = (amount: number, occurredAt: string): Transaction => ({
  id: `t${n++}`,
  accountId: 'a',
  currency: 'INR',
  kind: 'income',
  amount,
  occurredAt,
  source: 'Test Employer',
});

describe('dayKeyOf / formatDayHeading', () => {
  it('uses the IST calendar day', () => {
    expect(dayKeyOf('2026-12-11T18:29:59Z')).toBe('2026-12-11'); // 23:59 IST
    expect(dayKeyOf('2026-12-11T18:30:00Z')).toBe('2026-12-12'); // 00:00 IST
  });

  it.each([
    ['2026-12-12', 'Today'],
    ['2026-12-11', 'Yesterday'],
    ['2026-12-10', 'Thu, 10 Dec'],
    ['2025-12-31', 'Wed, 31 Dec 2025'], // other years show the year
  ])('labels %s as %p', (key, label) => {
    expect(formatDayHeading(key, NOW)).toBe(label);
  });

  it('treats just after IST midnight as a new "Today"', () => {
    expect(formatDayHeading('2026-12-13', '2026-12-12T18:30:00Z')).toBe(
      'Today',
    );
  });
});

describe('groupByDay', () => {
  it('groups by IST day, newest first, and nets refunds but not income', () => {
    const late = spend('expense', 50_00, '2026-12-12T07:00:00Z');
    const early = spend('expense', 20_00, '2026-12-12T03:00:00Z');
    const refund = spend('refund', 10_00, '2026-12-12T05:00:00Z');
    const salary = income(80_000_00, '2026-12-12T04:00:00Z');
    const yesterday = spend('expense', 30_00, '2026-12-11T18:29:00Z'); // 23:59 IST 11 Dec

    const groups = groupByDay([early, yesterday, salary, late, refund]);

    expect(groups.map(g => g.dayKey)).toEqual(['2026-12-12', '2026-12-11']);
    expect(groups[0].transactions).toEqual([late, refund, salary, early]);
    expect(groups[0].spent).toBe(60_00); // 50 + 20 − 10, salary ignored
    expect(groups[1].spent).toBe(30_00);
    expect(groups[0].received).toBe(80_000_00); // income only
    expect(groups[1].received).toBe(0);
  });

  it('adds up several incomes on one IST day, including ₹1 crore ones', () => {
    // 00:00 IST on 12 Dec is 18:30 UTC on 11 Dec.
    const a = income(1_00_00_000_00, '2026-12-11T18:30:00Z');
    const b = income(1, '2026-12-12T18:29:00Z');
    const [group] = groupByDay([a, b]);
    expect(group.dayKey).toBe('2026-12-12');
    expect(group.received).toBe(1_00_00_000_01);
    expect(group.spent).toBe(0);
  });

  it('returns nothing for no transactions', () => {
    expect(groupByDay([])).toEqual([]);
  });
});

describe('searchTransactions', () => {
  const chai = spend('expense', 20_00, NOW, 'Chai at Corner Cafe');
  const metro = spend('expense', 35_00, NOW, 'Metro', 'transport');
  const salary = income(1_00, NOW);

  it('matches merchant or income source, ignoring case and spaces', () => {
    expect(searchTransactions([chai, metro, salary], '  CHAI ')).toEqual([
      chai,
    ]);
    expect(searchTransactions([chai, metro, salary], 'employer')).toEqual([
      salary,
    ]);
  });

  it('returns everything for an empty query', () => {
    expect(searchTransactions([chai, metro], '')).toEqual([chai, metro]);
  });
});

describe('transfers in the list (F1)', () => {
  const transfer = (amount: number, occurredAt: string): TransferListItem => ({
    id: `x${n++}`,
    kind: 'transfer',
    fromAccountId: 'bank',
    toAccountId: 'cash',
    currency: 'INR',
    amount,
    occurredAt,
    note: 'ATM',
    fromName: 'Test Savings',
    toName: 'Test Cash',
  });

  it('are grouped by IST day but count as neither spent nor received', () => {
    const t = transfer(2_000_00, '2026-12-11T19:00:00Z'); // 00:30 IST on 12 Dec
    const chai = spend('expense', 20_00, '2026-12-12T05:00:00Z');
    const days = groupByDay<ListEntry>([
      t,
      chai,
      transfer(500_00, '2026-12-10T05:00:00Z'),
    ]);
    expect(days.map(d => [d.dayKey, d.spent, d.received])).toEqual([
      ['2026-12-12', 20_00, 0],
      ['2026-12-10', 0, 0],
    ]);
    expect(days[0].transactions).toEqual([chai, t]);
  });

  it('are found by either account name or the note', () => {
    const t = transfer(100, NOW);
    const entries: ListEntry[] = [t, spend('expense', 100, NOW, 'Test Cafe')];
    expect(searchTransactions(entries, 'savings')).toEqual([t]);
    expect(searchTransactions(entries, ' CASH ')).toEqual([t]);
    expect(searchTransactions(entries, 'atm')).toEqual([t]);
    expect(searchTransactions(entries, 'cafe')).toHaveLength(1);
  });
});
