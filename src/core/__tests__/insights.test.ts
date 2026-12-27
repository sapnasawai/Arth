import { generateInsights, monthSummary } from '../insights';
import type { CategoryId, Transaction } from '../types';

// 15 Dec 2026, 14:00 IST. Synthetic data only.
const NOW = '2026-12-15T08:30:00Z';
let n = 0;
const spend = (
  amount: number,
  day: string,
  categoryId: CategoryId = 'food',
  merchant = 'Test Merchant',
): Transaction => ({
  id: `t${++n}`,
  accountId: 'cash',
  currency: 'INR',
  kind: 'expense',
  amount,
  categoryId,
  merchant,
  occurredAt: `${day}T06:00:00Z`,
});

describe('generateInsights', () => {
  it('compares a category with the same days last month, not the whole month', () => {
    const insights = generateInsights(
      [
        spend(3_000_00, '2026-12-10'),
        spend(2_000_00, '2026-11-10'),
        spend(9_000_00, '2026-11-25'), // after the 15th: not compared
      ],
      NOW,
    );
    expect(insights).toEqual([
      {
        kind: 'category_change',
        categoryId: 'food',
        thisMonth: 3_000_00,
        lastMonthSameDays: 2_000_00,
        changePercent: 50,
      },
    ]);
  });

  it('ignores small or modest changes', () => {
    expect(
      generateInsights(
        [spend(400_00, '2026-12-10'), spend(100_00, '2026-11-10')],
        NOW,
      ),
    ).toEqual([]);
    expect(
      generateInsights(
        [spend(2_200_00, '2026-12-10'), spend(2_000_00, '2026-11-10')],
        NOW,
      ),
    ).toEqual([]);
  });

  it('reports a drop as well as a rise', () => {
    const [insight] = generateInsights(
      [
        spend(1_000_00, '2026-12-05', 'transport'),
        spend(2_000_00, '2026-11-05', 'transport'),
      ],
      NOW,
    );
    expect(insight).toMatchObject({
      categoryId: 'transport',
      changePercent: -50,
    });
  });

  it('adds up small spends under ₹100 once there are at least five', () => {
    const smalls = [10_00, 20_00, 20_00, 45_00, 99_99].map(a =>
      spend(a, '2026-12-03'),
    );
    expect(
      generateInsights(smalls.slice(0, 4), NOW).some(
        i => i.kind === 'small_spends',
      ),
    ).toBe(false);
    expect(
      generateInsights([...smalls, spend(100_00, '2026-12-03')], NOW),
    ).toContainEqual({
      kind: 'small_spends',
      count: 5,
      total: 194_99,
    });
  });

  it('names the most frequent place, skipping placeholder names', () => {
    const insights = generateInsights(
      [
        ...[1, 2, 3].map(d =>
          spend(40_00, `2026-12-0${d}`, 'food', 'Test Chai Stall'),
        ),
        ...[1, 2, 3, 4].map(d =>
          spend(500_00, `2026-12-0${d}`, 'food', 'Food & dining'),
        ),
        spend(40_00, '2026-12-04', 'food', ' test chai stall '),
      ],
      NOW,
      { ignoreMerchants: ['Food & dining'] },
    );
    expect(insights).toContainEqual({
      kind: 'frequent_merchant',
      merchant: 'Test Chai Stall',
      count: 4,
      total: 160_00,
    });
  });

  it('compares 31 March with the whole of February', () => {
    const insights = generateInsights(
      [spend(3_000_00, '2027-03-30'), spend(2_000_00, '2027-02-27')],
      '2027-03-31T08:30:00Z',
    );
    expect(insights[0]).toMatchObject({ changePercent: 50 });
  });

  it('returns nothing for an empty month', () => {
    expect(generateInsights([], NOW)).toEqual([]);
  });
});

describe('monthSummary', () => {
  it('totals a month with refunds and income, against the whole previous month', () => {
    const tx: Transaction[] = [
      spend(1_000_00, '2026-12-02', 'food'),
      { ...spend(200_00, '2026-12-03', 'food'), kind: 'refund' } as Transaction,
      spend(500_00, '2026-11-20', 'food'),
      {
        id: 'inc',
        accountId: 'bank',
        currency: 'INR',
        kind: 'income',
        amount: 50_000_00,
        source: 'Test Employer',
        occurredAt: '2026-12-01T06:00:00Z',
      },
    ];
    expect(monthSummary(tx, '2026-12')).toEqual({
      month: '2026-12',
      income: 50_000_00,
      spent: 800_00,
      leftOver: 49_200_00,
      previousSpent: 500_00,
      partial: false,
      categories: [{ categoryId: 'food', amount: 800_00, previous: 500_00 }],
    });
  });

  it('wraps from January back to December', () => {
    expect(
      monthSummary([spend(100_00, '2026-12-31')], '2027-01').previousSpent,
    ).toBe(100_00);
  });

  it('compares the current month with the same days of last month', () => {
    const summary = monthSummary(
      [
        spend(100_00, '2026-12-03'),
        spend(200_00, '2026-11-02'),
        spend(900_00, '2026-11-20'),
      ],
      '2026-12',
      { throughDay: 15 },
    );
    expect(summary).toMatchObject({
      spent: 100_00,
      previousSpent: 200_00,
      partial: true,
    });
  });

  it('uses the IST day: 30 Nov 19:00 UTC is 1 Dec, 00:30 IST', () => {
    expect(monthSummary([spend(100_00, '2026-11-30')], '2026-12').spent).toBe(
      0,
    );
    const late: Transaction = {
      ...spend(100_00, '2026-11-30'),
      occurredAt: '2026-11-30T19:00:00Z',
    };
    expect(monthSummary([late], '2026-12', { throughDay: 1 }).spent).toBe(
      100_00,
    );
  });

  it('compares 29 March with a leap February in full', () => {
    expect(
      monthSummary([spend(100_00, '2028-02-29')], '2028-03', { throughDay: 31 })
        .previousSpent,
    ).toBe(100_00);
  });

  it('can be negative when refunds outweigh spending', () => {
    const refund = {
      ...spend(500_00, '2026-12-03'),
      kind: 'refund',
    } as Transaction;
    expect(monthSummary([refund], '2026-12')).toMatchObject({
      spent: -500_00,
      leftOver: 500_00,
    });
  });
});

describe('generateInsights — edge cases', () => {
  it('never says 100% less while something was spent', () => {
    const [insight] = generateInsights(
      [spend(500_00, '2026-12-05'), spend(1_00_000_00, '2026-11-05')],
      NOW,
    );
    expect(insight).toMatchObject({ changePercent: -99 });
  });

  it('picks the larger change even when both round to the same percent', () => {
    const [insight] = generateInsights(
      [
        spend(1_304_90, '2026-12-05', 'food'),
        spend(1_000_00, '2026-11-05', 'food'), // +30.49%
        spend(1_304_00, '2026-12-05', 'transport'),
        spend(1_000_00, '2026-11-05', 'transport'), // +30.40%
      ],
      NOW,
    );
    expect(insight).toMatchObject({ categoryId: 'food' });
  });
});
