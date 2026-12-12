import { calculateDailyAllowance } from '../dailyAllowance';

// 21 Nov IST → 10 days remaining (21st to 30th inclusive).
const NOV_21 = '2026-11-21T06:00:00Z';

describe('calculateDailyAllowance', () => {
  it('divides what is left after spending and bills by days remaining', () => {
    expect(
      calculateDailyAllowance({
        monthlyBudget: 30_000_00,
        spentThisMonth: 12_000_00,
        upcomingBills: 3_000_00,
        now: NOV_21,
      }),
    ).toEqual({
      status: 'on_track',
      perDay: 1_500_00,
      remainingThisMonth: 15_000_00,
      daysRemaining: 10,
    });
  });

  it('rounds down so the safe amount is never overstated', () => {
    const result = calculateDailyAllowance({
      monthlyBudget: 10_001,
      spentThisMonth: 0,
      upcomingBills: 0,
      now: '2026-11-28T06:00:00Z', // 3 days remaining
    });
    expect(result).toMatchObject({ status: 'on_track', perDay: 3_333 });
  });

  it('gives the whole remainder on the last day of the month', () => {
    const result = calculateDailyAllowance({
      monthlyBudget: 30_000_00,
      spentThisMonth: 29_000_00,
      upcomingBills: 0,
      now: '2026-11-30T12:00:00Z',
    });
    expect(result).toMatchObject({
      status: 'on_track',
      perDay: 1_000_00,
      daysRemaining: 1,
    });
  });

  it('reports how far over budget the user is', () => {
    const result = calculateDailyAllowance({
      monthlyBudget: 30_000_00,
      spentThisMonth: 29_000_00,
      upcomingBills: 2_500_00,
      now: NOV_21,
    });
    expect(result).toEqual({
      status: 'limit_reached',
      overBy: 1_500_00,
      daysRemaining: 10,
    });
  });

  it('treats exactly reaching the budget as limit reached, over by ₹0', () => {
    const result = calculateDailyAllowance({
      monthlyBudget: 30_000_00,
      spentThisMonth: 30_000_00,
      upcomingBills: 0,
      now: NOV_21,
    });
    expect(result).toEqual({
      status: 'limit_reached',
      overBy: 0,
      daysRemaining: 10,
    });
  });

  it('handles a ₹0 budget', () => {
    const result = calculateDailyAllowance({
      monthlyBudget: 0,
      spentThisMonth: 500_00,
      upcomingBills: 0,
      now: NOV_21,
    });
    expect(result).toMatchObject({ status: 'limit_reached', overBy: 500_00 });
  });

  it('increases the allowance when refunds exceed spending', () => {
    const result = calculateDailyAllowance({
      monthlyBudget: 10_000_00,
      spentThisMonth: -1_000_00,
      upcomingBills: 0,
      now: NOV_21,
    });
    expect(result).toMatchObject({ status: 'on_track', perDay: 1_100_00 });
  });

  it('uses the IST date for days remaining', () => {
    // 18:30 UTC on 30 Nov is already 1 Dec in IST: a fresh 31-day month.
    const result = calculateDailyAllowance({
      monthlyBudget: 31_000_00,
      spentThisMonth: 0,
      upcomingBills: 0,
      now: '2026-11-30T18:30:00Z',
    });
    expect(result).toMatchObject({ perDay: 1_000_00, daysRemaining: 31 });
  });

  it('rejects negative budgets or bills and non-integer amounts', () => {
    const base = {
      monthlyBudget: 100,
      spentThisMonth: 0,
      upcomingBills: 0,
      now: NOV_21,
    };
    expect(() =>
      calculateDailyAllowance({ ...base, monthlyBudget: -1 }),
    ).toThrow(RangeError);
    expect(() =>
      calculateDailyAllowance({ ...base, upcomingBills: -1 }),
    ).toThrow(RangeError);
    expect(() =>
      calculateDailyAllowance({ ...base, spentThisMonth: 0.5 }),
    ).toThrow(RangeError);
  });
});
