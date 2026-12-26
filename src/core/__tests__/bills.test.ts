import {
  billsThisMonth,
  committedBillsTotal,
  effectiveDueDay,
  unpaidBills,
} from '../bills';
import type { BillPayment, RecurringBill } from '../types';

// Synthetic bills only.
const bill = (
  id: string,
  dueDay: number,
  amount = 1_000_00,
): RecurringBill => ({
  id,
  name: `Test ${id}`,
  amount,
  dueDay,
  categoryId: 'bills',
});
const paid = (
  billId: string,
  month: string,
  actual = 1_000_00,
): BillPayment => ({
  billId,
  month,
  transactionId: `t-${billId}`,
  expected: 1_000_00,
  actual,
});

// 15 Dec 2026, 14:00 IST.
const NOW = '2026-12-15T08:30:00Z';

describe('effectiveDueDay (F3)', () => {
  it.each([
    [31, '2026-11', 30],
    [31, '2026-12', 31],
    [30, '2027-02', 28],
    [29, '2028-02', 29], // leap year
    [5, '2027-02', 5],
  ])('day %p in %p → %p', (day, month, expected) => {
    expect(effectiveDueDay(day, month)).toBe(expected);
  });
});

describe('billsThisMonth (F2)', () => {
  it('marks status from the date only while unpaid', () => {
    const rows = billsThisMonth(
      [bill('late', 5), bill('today', 15), bill('soon', 20), bill('done', 1)],
      [paid('done', '2026-12')],
      NOW,
    );
    expect(rows.map(r => [r.bill.id, r.status])).toEqual([
      ['late', 'overdue'],
      ['today', 'due_today'],
      ['soon', 'upcoming'],
      ['done', 'paid'],
    ]);
  });

  it('keeps an unpaid bill committed after its due day (the F2 bug)', () => {
    // Before the fix, a bill due on the 5th dropped out of "upcoming" on the
    // 5th even if unpaid, raising safe-to-spend.
    const rows = billsThisMonth([bill('rent', 5, 18_000_00)], [], NOW);
    expect(committedBillsTotal(rows)).toBe(18_000_00);
  });

  it('stops committing a bill once paid early, so it never counts twice', () => {
    const rows = billsThisMonth(
      [bill('rent', 28, 18_000_00)],
      [paid('rent', '2026-12')],
      NOW,
    );
    expect(committedBillsTotal(rows)).toBe(0);
    expect(unpaidBills(rows)).toEqual([]);
  });

  it("ignores last month's payment: a new month starts unpaid (O5)", () => {
    const rows = billsThisMonth(
      [bill('rent', 5)],
      [paid('rent', '2026-11')],
      NOW,
    );
    expect(rows[0].status).toBe('overdue');
  });

  it('shows the difference between paid and expected (O7)', () => {
    const rows = billsThisMonth(
      [bill('power', 10)],
      [paid('power', '2026-12', 950_00)],
      NOW,
    );
    expect(rows[0].difference).toBe(-50_00);
  });

  it('treats a day-31 bill in a 30-day month as due on the 30th (F3)', () => {
    const rows = billsThisMonth([bill('emi', 31)], [], '2026-11-30T08:30:00Z');
    expect(rows[0]).toMatchObject({ dueDay: 30, status: 'due_today' });
  });
});
