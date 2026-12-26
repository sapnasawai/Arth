import {
  earliestMonth,
  monthAnalytics,
  shiftMonth,
  TREND_MONTHS,
} from '../analytics';
import type { CategoryId, Transaction } from '../types';

// 15 Dec 2026, 14:00 IST. Synthetic data only.
const NOW = '2026-12-15T08:30:00Z';
let n = 0;
const at = (day: string, time = '06:00:00') => `${day}T${time}Z`;
const spend = (
  amount: number,
  occurredAt: string,
  categoryId: CategoryId = 'food',
): Transaction => ({
  id: `t${++n}`,
  accountId: 'cash',
  currency: 'INR',
  kind: 'expense',
  amount,
  categoryId,
  merchant: 'Test Merchant',
  occurredAt,
});
const refund = (
  amount: number,
  occurredAt: string,
  categoryId: CategoryId = 'food',
): Transaction => ({
  id: `t${++n}`,
  accountId: 'cash',
  currency: 'INR',
  kind: 'refund',
  amount,
  categoryId,
  merchant: 'Test Merchant',
  occurredAt,
});
const income = (amount: number, occurredAt: string): Transaction => ({
  id: `t${++n}`,
  accountId: 'bank',
  currency: 'INR',
  kind: 'income',
  amount,
  source: 'Test Employer',
  occurredAt,
});

describe('shiftMonth', () => {
  it('moves across year boundaries both ways', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2025-12', 1)).toBe('2026-01');
    expect(shiftMonth('2026-12', -5)).toBe('2026-07');
    expect(shiftMonth('2026-03', 0)).toBe('2026-03');
  });

  it('rejects malformed keys', () => {
    expect(() => shiftMonth('2026-13', 1)).toThrow(RangeError);
    expect(() => shiftMonth('Dec', 1)).toThrow(RangeError);
  });
});

describe('earliestMonth', () => {
  it('is null with no records and uses IST months', () => {
    expect(earliestMonth([])).toBeNull();
    // 00:30 IST on 1 Nov is still 31 Oct in UTC.
    expect(
      earliestMonth([
        spend(100_00, at('2026-12-02')),
        spend(100_00, '2026-10-31T19:00:00Z'),
      ]),
    ).toBe('2026-11');
  });
});

describe('monthAnalytics', () => {
  it('handles an empty month without dividing by zero', () => {
    const a = monthAnalytics([], '2026-12', NOW);
    expect(a.spent).toBe(0);
    expect(a.income).toBe(0);
    expect(a.categories).toEqual([]);
    expect(a.highestDay).toBeNull();
    expect(a.daily).toHaveLength(31);
    expect(a.daily.every(d => d.net === 0)).toBe(true);
    expect(a.trend).toHaveLength(TREND_MONTHS);
    expect(a.trend.every(t => t.spent === 0 && t.income === 0)).toBe(true);
  });

  it('gives a single category the whole share and a full bar', () => {
    const a = monthAnalytics(
      [spend(250_00, at('2026-12-03')), spend(150_00, at('2026-12-04'))],
      '2026-12',
      NOW,
    );
    expect(a.spent).toBe(400_00);
    expect(a.categories).toEqual([
      {
        categoryId: 'food',
        net: 400_00,
        previous: 0,
        share: 1,
        fraction: 1,
      },
    ]);
  });

  it('nets refunds per category and lists net-refunded ones last, with no bar', () => {
    const a = monthAnalytics(
      [
        spend(300_00, at('2026-12-02'), 'food'),
        spend(100_00, at('2026-12-02'), 'transport'),
        spend(500_00, at('2026-12-03'), 'shopping'),
        refund(800_00, at('2026-12-04'), 'shopping'),
        // Spend and refund cancel out: nothing to say about it.
        spend(50_00, at('2026-12-05'), 'health'),
        refund(50_00, at('2026-12-06'), 'health'),
      ],
      '2026-12',
      NOW,
    );
    expect(a.categories.map(c => [c.categoryId, c.net])).toEqual([
      ['food', 300_00],
      ['transport', 100_00],
      ['shopping', -300_00],
    ]);
    expect(a.categories[0].share).toBe(0.75);
    expect(a.categories[1].share).toBe(0.25);
    expect(a.categories[1].fraction).toBeCloseTo(1 / 3);
    expect(a.categories[2]).toMatchObject({ share: 0, fraction: 0 });
    // Spent is the plain net, refunds included.
    expect(a.spent).toBe(100_00);
  });

  it('shows an all-refund month as negative spent with no bars', () => {
    const a = monthAnalytics(
      [
        refund(200_00, at('2026-12-05')),
        refund(100_00, at('2026-12-07'), 'bills'),
      ],
      '2026-12',
      NOW,
    );
    expect(a.spent).toBe(-300_00);
    expect(a.categories.map(c => c.net)).toEqual([-200_00, -100_00]);
    expect(a.categories.every(c => c.share === 0 && c.fraction === 0)).toBe(
      true,
    );
    expect(a.highestDay).toBeNull();
    expect(a.daily.every(d => d.net <= 0)).toBe(true);
    expect(a.daily[4].net).toBe(-200_00);
  });

  it('assigns spends to the IST day and month, not the UTC one', () => {
    const a = monthAnalytics(
      [
        // 00:30 IST on 1 Dec: belongs to December, day 1.
        spend(100_00, '2026-11-30T19:00:00Z'),
        // 23:59 IST on 30 Nov: November.
        spend(900_00, '2026-11-30T18:29:00Z'),
      ],
      '2026-12',
      NOW,
    );
    expect(a.spent).toBe(100_00);
    expect(a.daily[0].net).toBe(100_00);
    expect(a.previousSpent).toBe(0); // 30 Nov is after the compared 15 days
    expect(a.trend.at(-2)).toMatchObject({ month: '2026-11', spent: 900_00 });
  });

  it('compares the current partial month with the same days of last month', () => {
    const a = monthAnalytics(
      [
        spend(1_200_00, at('2026-12-05')),
        spend(800_00, at('2026-11-05')),
        spend(5_000_00, at('2026-11-25')), // after the 15th: not compared
      ],
      '2026-12',
      NOW,
    );
    expect(a.isCurrent).toBe(true);
    expect(a.partial).toBe(true);
    expect(a.throughDay).toBe(15);
    expect(a.previousSpent).toBe(800_00);
    expect(a.categories[0].previous).toBe(800_00);
    expect(a.daily.filter(d => d.future).map(d => d.day)).toEqual(
      Array.from({ length: 16 }, (_, i) => 16 + i),
    );
  });

  it('uses the same 1st-to-today window for the current month everywhere', () => {
    const a = monthAnalytics(
      [
        spend(5_000_00, at('2026-12-10')),
        income(1_000_00, at('2026-12-01')),
        // Dated later this month (e.g. a clock ahead): not "so far" anywhere.
        spend(20_000_00, at('2026-12-20')),
        income(9_000_00, at('2026-12-28')),
      ],
      '2026-12',
      NOW,
    );
    expect(a.spent).toBe(5_000_00);
    expect(a.trend[5]).toEqual({
      month: '2026-12',
      spent: a.spent,
      income: a.income,
    });
    expect(a.trend[5].income).toBe(1_000_00);
  });

  it('says whether the compared window had any records and was a whole month', () => {
    const none = monthAnalytics(
      [spend(100_00, at('2026-12-02'))],
      '2026-12',
      NOW,
    );
    expect(none).toMatchObject({
      previousMonth: '2026-11',
      previousWhole: false,
      previousHasRecords: false,
      previousSpent: 0,
    });
    const cancelled = monthAnalytics(
      [spend(100_00, at('2026-11-02')), refund(100_00, at('2026-11-03'))],
      '2026-12',
      NOW,
    );
    expect(cancelled).toMatchObject({
      previousHasRecords: true,
      previousSpent: 0,
    });
    // Income alone is not spending activity.
    expect(
      monthAnalytics([income(100_00, at('2026-11-02'))], '2026-12', NOW)
        .previousHasRecords,
    ).toBe(false);
    expect(monthAnalytics([], '2026-11', NOW).previousWhole).toBe(true);
    expect(
      monthAnalytics([], '2027-03', '2027-03-31T10:00:00Z').previousWhole,
    ).toBe(true);
    expect(
      monthAnalytics([], '2027-03', '2027-03-28T10:00:00Z').previousWhole,
    ).toBe(true); // 28 Feb is February's last day
    expect(
      monthAnalytics([], '2027-03', '2027-03-27T10:00:00Z').previousWhole,
    ).toBe(false);
  });

  it('compares a past full month with the whole previous month', () => {
    const a = monthAnalytics(
      [
        spend(1_000_00, at('2026-11-28')),
        spend(800_00, at('2026-10-05')),
        spend(700_00, at('2026-10-31')),
      ],
      '2026-11',
      NOW,
    );
    expect(a.isCurrent).toBe(false);
    expect(a.partial).toBe(false);
    expect(a.throughDay).toBe(30);
    expect(a.daily).toHaveLength(30);
    expect(a.daily.some(d => d.future)).toBe(false);
    // 31 Oct counts even though November has only 30 days.
    expect(a.previousSpent).toBe(1_500_00);
    expect(a.categories[0].previous).toBe(1_500_00);
  });

  it('has 29 days in a leap February and 28 otherwise', () => {
    const leapNow = '2028-03-10T06:00:00Z';
    const leap = monthAnalytics(
      [spend(400_00, at('2028-02-29'))],
      '2028-02',
      leapNow,
    );
    expect(leap.daily).toHaveLength(29);
    expect(leap.highestDay).toEqual({ day: 29, net: 400_00 });
    expect(leap.throughDay).toBe(29);

    expect(monthAnalytics([], '2026-02', NOW).daily).toHaveLength(28);
  });

  it('clamps the compared days to a shorter previous month', () => {
    // 31 March 2027: February 2027 has 28 days, all compared.
    const a = monthAnalytics(
      [spend(100_00, at('2027-03-31')), spend(300_00, at('2027-02-28'))],
      '2027-03',
      '2027-03-31T10:00:00Z',
    );
    expect(a.previousSpent).toBe(300_00);
  });

  it('labels the highest day, keeping the earliest on a tie', () => {
    const a = monthAnalytics(
      [
        spend(300_00, at('2026-12-02')),
        spend(500_00, at('2026-12-04')),
        spend(500_00, at('2026-12-09')),
        refund(100_00, at('2026-12-09')),
      ],
      '2026-12',
      NOW,
    );
    expect(a.highestDay).toEqual({ day: 4, net: 500_00 });
    expect(a.daily[1].net).toBe(300_00);
    expect(a.daily[8].net).toBe(400_00);
  });

  it('builds six months of spent and income ending with the chosen month', () => {
    const a = monthAnalytics(
      [
        income(50_000_00, at('2026-09-01')),
        spend(2_000_00, at('2026-09-10')),
        spend(4_000_00, at('2026-06-10')),
        refund(1_000_00, at('2026-06-11')),
        spend(9_999_00, at('2026-05-31')), // seven months back: outside
      ],
      '2026-10',
      NOW,
    );
    expect(a.trend.map(t => t.month)).toEqual([
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
    ]);
    expect(a.trend[0].spent).toBe(9_999_00);
    expect(a.trend[1]).toMatchObject({ spent: 3_000_00, income: 0 });
    expect(a.trend[4]).toMatchObject({ spent: 2_000_00, income: 50_000_00 });
    expect(a.trend[2]).toMatchObject({ spent: 0, income: 0 });
  });

  it('ignores income in spending and keeps every amount integer paise', () => {
    const a = monthAnalytics(
      [income(10_000_00, at('2026-12-01')), spend(333_33, at('2026-12-02'))],
      '2026-12',
      NOW,
    );
    expect(a.spent).toBe(333_33);
    expect(a.income).toBe(10_000_00);
    expect(a.daily[0].net).toBe(0);
    for (const value of [
      a.spent,
      a.income,
      a.previousSpent,
      ...a.categories.map(c => c.net),
      ...a.daily.map(d => d.net),
      ...a.trend.map(t => t.spent),
    ]) {
      expect(Number.isSafeInteger(value)).toBe(true);
    }
  });

  it('rejects a future month', () => {
    expect(() => monthAnalytics([], '2027-01', NOW)).toThrow(RangeError);
  });
});
