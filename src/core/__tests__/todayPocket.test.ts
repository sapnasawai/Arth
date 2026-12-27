import {
  calculateTodayPocket,
  leftForDisplay,
  overForDisplay,
  type TodayPocketInput,
} from '../todayPocket';
import type { Transaction } from '../types';

// 12 Dec 2026, 14:00 IST → 20 days remaining (12th to 31st inclusive).
const NOW = '2026-12-12T08:30:00Z';

let nextId = 0;
const base = { accountId: 'acc-test', currency: 'INR' } as const;
function spend(amount: number, occurredAt: string, id?: string): Transaction {
  return {
    ...base,
    id: id ?? `tx-${++nextId}`,
    kind: 'expense',
    amount,
    categoryId: 'food',
    merchant: 'Test Merchant',
    occurredAt,
  };
}
function refund(amount: number, occurredAt: string): Transaction {
  return {
    ...base,
    id: `tx-${++nextId}`,
    kind: 'refund',
    amount,
    categoryId: 'shopping',
    merchant: 'Test Online Store',
    occurredAt,
  };
}
function income(amount: number, occurredAt: string): Transaction {
  return {
    ...base,
    id: `tx-${++nextId}`,
    kind: 'income',
    amount,
    source: 'Test Employer',
    occurredAt,
  };
}

function pocket(overrides: Partial<TodayPocketInput>) {
  return calculateTodayPocket({
    monthlyBudget: 30_000_00,
    transactions: [],
    upcomingBills: 0,
    billPaymentTransactionIds: new Set(),
    now: NOW,
    ...overrides,
  });
}

describe('calculateTodayPocket', () => {
  it('fixes the allowance at the start of the day and drains only "left"', () => {
    const result = pocket({
      monthlyBudget: 40_000_00,
      upcomingBills: 2_000_00,
      transactions: [
        spend(10_000_00, '2026-12-05T06:00:00Z'), // earlier this month
        spend(300_00, '2026-12-12T03:00:00Z'), // today, 08:30 IST
      ],
    });
    // (40,000 − 10,000 − 2,000) ÷ 20 = 1,400; today's ₹300 doesn't shrink it.
    expect(result).toEqual({
      status: 'open',
      allowance: 1_400_00,
      spentToday: 300_00,
      left: 1_100_00,
      overToday: 0,
      fraction: 1_100_00 / 1_400_00,
      daysRemaining: 20,
    });
  });

  it('gives a full pocket when nothing is spent today', () => {
    const result = pocket({});
    expect(result).toMatchObject({
      status: 'open',
      allowance: 1_500_00,
      spentToday: 0,
      left: 1_500_00,
      fraction: 1,
    });
  });

  it('rounds the allowance down so it is never overstated', () => {
    // 10,001 paise over 20 days = 500.05 → 500.
    const result = pocket({ monthlyBudget: 10_001 });
    expect(result).toMatchObject({ status: 'open', allowance: 500 });
  });

  describe('IST midnight is the day boundary', () => {
    it('counts a spend at 00:00 IST as today', () => {
      // 2026-12-11T18:30Z is exactly midnight starting 12 Dec IST.
      const result = pocket({
        transactions: [spend(100_00, '2026-12-11T18:30:00Z')],
      });
      expect(result).toMatchObject({ spentToday: 100_00 });
    });

    it('counts a spend at 23:59 IST yesterday as before today', () => {
      // 23:59:59 on 11 Dec IST: it lowers the allowance, not today's spending.
      const result = pocket({
        transactions: [spend(1_900_00, '2026-12-11T18:29:59Z')],
      });
      // (30,000 − 1,900) ÷ 20 = 1,405.
      expect(result).toMatchObject({
        allowance: 1_405_00,
        spentToday: 0,
        left: 1_405_00,
      });
    });

    it('refills at midnight: yesterday’s overspend lowers the new allowance instead', () => {
      const transactions = [spend(2_000_00, '2026-12-12T06:00:00Z')];
      const today = pocket({ transactions });
      expect(today).toMatchObject({ allowance: 1_500_00, left: -500_00 });
      // Just after midnight, 13 Dec IST: 19 days left.
      const tomorrow = pocket({ transactions, now: '2026-12-12T18:30:00Z' });
      // (30,000 − 2,000) ÷ 19, rounded down to the paisa.
      expect(tomorrow).toMatchObject({
        status: 'open',
        allowance: Math.floor(28_000_00 / 19),
        spentToday: 0,
        overToday: 0,
        fraction: 1,
        daysRemaining: 19,
      });
    });
  });

  it('reports going over today’s limit, with the arc fraction negative', () => {
    const result = pocket({
      transactions: [spend(1_800_00, '2026-12-12T05:00:00Z')],
    });
    expect(result).toMatchObject({
      status: 'open',
      allowance: 1_500_00,
      left: -300_00,
      overToday: 300_00,
    });
    expect(result.status === 'open' && result.fraction).toBeLessThan(0);
  });

  it('is exactly empty, not over, when today’s spending equals the allowance', () => {
    const result = pocket({
      transactions: [spend(1_500_00, '2026-12-12T05:00:00Z')],
    });
    expect(result).toMatchObject({ left: 0, overToday: 0, fraction: 0 });
    expect(Object.is(result.status === 'open' && result.overToday, -0)).toBe(
      false,
    );
  });

  it('nets refunds received today against today’s spending', () => {
    const result = pocket({
      transactions: [
        spend(400_00, '2026-12-12T04:00:00Z'),
        refund(150_00, '2026-12-12T05:00:00Z'),
      ],
    });
    expect(result).toMatchObject({ spentToday: 250_00, left: 1_250_00 });
  });

  it('spreads a refund beyond today’s spending over the days left (L1)', () => {
    // ₹500 spent and ₹2,000 refunded today: today nets to ₹0, and the other
    // ₹1,500 counts as before today, raising every remaining day a little
    // instead of showing "₹3,000 of ₹1,500".
    const result = pocket({
      transactions: [
        spend(500_00, '2026-12-12T04:00:00Z'),
        refund(2_000_00, '2026-12-12T05:00:00Z'),
      ],
    });
    // (30,000 + 1,500) ÷ 20 = 1,575.
    expect(result).toEqual({
      status: 'open',
      allowance: 1_575_00,
      spentToday: 0,
      left: 1_575_00,
      overToday: 0,
      fraction: 1,
      daysRemaining: 20,
    });
  });

  it('never shows more left than today’s allowance', () => {
    const result = pocket({
      transactions: [refund(600_00, '2026-12-12T05:00:00Z')],
    });
    expect(result).toMatchObject({ spentToday: 0, fraction: 1 });
    expect(result.status === 'open' && result.left).toBe(
      result.status === 'open' && result.allowance,
    );
  });

  it('reopens the pocket when a refund today brings the month back under budget (M1)', () => {
    // Budget ₹40,000; ₹40,500 spent on 5 Dec; ₹2,000 refunded today.
    // Budgets shows ₹1,500 left, so Home must not say "used up".
    const result = pocket({
      monthlyBudget: 40_000_00,
      transactions: [
        spend(40_500_00, '2026-12-05T05:00:00Z'),
        refund(2_000_00, '2026-12-12T05:00:00Z'),
      ],
    });
    // ₹1,500 ÷ 20 days = ₹75 a day.
    expect(result).toEqual({
      status: 'open',
      allowance: 75_00,
      spentToday: 0,
      left: 75_00,
      overToday: 0,
      fraction: 1,
      daysRemaining: 20,
    });
  });

  it('ignores income entirely', () => {
    const result = pocket({
      transactions: [income(50_000_00, '2026-12-12T04:00:00Z')],
    });
    expect(result).toMatchObject({ allowance: 1_500_00, spentToday: 0 });
  });

  it('treats a bill paid today as a bill, not as today’s spending', () => {
    // Rent ₹18,000 marked paid today: it was committed as an unpaid bill
    // this morning, so the allowance must not move and today isn't "over".
    const before = pocket({ upcomingBills: 18_000_00 });
    const after = pocket({
      upcomingBills: 0,
      transactions: [spend(18_000_00, '2026-12-12T05:00:00Z', 'rent-paid')],
      billPaymentTransactionIds: new Set(['rent-paid']),
    });
    expect(before).toMatchObject({ allowance: 600_00, left: 600_00 });
    expect(after).toEqual(before);
  });

  it('says "not set" with no monthly budget, but still totals today', () => {
    const result = pocket({
      monthlyBudget: 0,
      transactions: [spend(120_00, '2026-12-12T05:00:00Z')],
    });
    expect(result).toEqual({ status: 'no_budget', spentToday: 120_00 });
  });

  describe('monthly budget used up before today', () => {
    it('says by how much the month is over', () => {
      const result = pocket({
        monthlyBudget: 10_000_00,
        upcomingBills: 1_000_00,
        transactions: [
          spend(9_500_00, '2026-12-03T05:00:00Z'),
          spend(200_00, '2026-12-12T05:00:00Z'),
        ],
      });
      // 10,000 − 9,500 − 1,000 = −500 before today; −700 now.
      expect(result).toEqual({
        status: 'month_used_up',
        overBy: 700_00,
        spentToday: 200_00,
        daysRemaining: 20,
      });
    });

    it('reports exactly at budget as over by ₹0, never −₹0', () => {
      const result = pocket({
        monthlyBudget: 10_000_00,
        transactions: [spend(10_000_00, '2026-12-03T05:00:00Z')],
      });
      expect(result).toMatchObject({ status: 'month_used_up' });
      expect(result.status === 'month_used_up' && result.overBy).toBe(0);
      expect(
        Object.is(result.status === 'month_used_up' && result.overBy, -0),
      ).toBe(false);
    });
  });

  describe('a ₹0 allowance (less than a paisa a day left)', () => {
    const tiny = { monthlyBudget: 10_00, upcomingBills: 9_90 }; // 10 paise over 20 days
    it('is empty, not over, when nothing is spent', () => {
      expect(pocket(tiny)).toMatchObject({
        status: 'open',
        allowance: 0,
        left: 0,
        fraction: 0,
      });
    });

    it('is over when anything is spent today', () => {
      const result = pocket({
        ...tiny,
        transactions: [spend(5_00, '2026-12-12T05:00:00Z')],
      });
      expect(result).toMatchObject({ overToday: 5_00, fraction: -1 });
    });
  });

  it('gives the whole remainder on the last day of the month', () => {
    const result = pocket({
      monthlyBudget: 30_000_00,
      transactions: [
        spend(29_000_00, '2026-12-10T05:00:00Z'),
        spend(250_00, '2026-12-31T05:00:00Z'),
      ],
      now: '2026-12-31T12:00:00Z',
    });
    expect(result).toMatchObject({
      status: 'open',
      allowance: 1_000_00,
      spentToday: 250_00,
      left: 750_00,
      daysRemaining: 1,
    });
  });

  it('ignores last month’s spending on the first day of a month', () => {
    const result = pocket({
      transactions: [spend(25_000_00, '2026-11-30T12:00:00Z')],
      now: '2026-12-01T00:00:00Z', // 05:30 IST on 1 Dec, 31 days left
    });
    expect(result).toMatchObject({
      allowance: Math.floor(30_000_00 / 31),
      spentToday: 0,
    });
  });

  it('rejects non-integer amounts', () => {
    expect(() => pocket({ monthlyBudget: 0.5 })).toThrow();
  });
});

describe('display rounding never overstates (L3)', () => {
  it('rounds "left" down to whole rupees', () => {
    expect(leftForDisplay(99_60)).toBe(99_00);
    expect(leftForDisplay(99_99)).toBe(99_00);
    expect(leftForDisplay(100_00)).toBe(100_00);
    expect(leftForDisplay(99)).toBe(0);
  });

  it('shows nothing left, not a negative, when over', () => {
    expect(leftForDisplay(0)).toBe(0);
    expect(leftForDisplay(-250_00)).toBe(0);
  });

  it('rounds "over" up to whole rupees, so it never reads ₹0 over', () => {
    expect(overForDisplay(1)).toBe(1_00);
    expect(overForDisplay(154_01)).toBe(155_00);
    expect(overForDisplay(155_00)).toBe(155_00);
    expect(overForDisplay(0)).toBe(0);
  });

  it('rejects non-integer paise', () => {
    expect(() => leftForDisplay(0.5)).toThrow();
    expect(() => overForDisplay(0.5)).toThrow();
  });
});
