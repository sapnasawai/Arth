import { daysInMonth, monthKeyOf, toIstDate } from './dates';
import { sumPaise } from './money';
import type { BillPayment, MonthKey, Paise, RecurringBill } from './types';

export type BillStatus = 'overdue' | 'due_today' | 'upcoming' | 'paid';

export interface BillThisMonth {
  bill: RecurringBill;
  /** The due day in this month: 31 becomes 30 in a 30-day month (F3). */
  dueDay: number;
  status: BillStatus;
  payment: BillPayment | null;
  /** actual − expected for a paid bill (positive: paid more). Null if unpaid. */
  difference: Paise | null;
}

/** A bill's due day in a given month, clamped to the month's last day (F3). */
export function effectiveDueDay(dueDay: number, month: MonthKey): number {
  const [year, m] = month.split('-').map(Number);
  return Math.min(dueDay, daysInMonth(year, m));
}

const ORDER: Record<BillStatus, number> = {
  overdue: 0,
  due_today: 1,
  upcoming: 2,
  paid: 3,
};

/**
 * Every bill's state for the current IST month (F2 fix):
 * - Paid means the user marked it paid; nothing is inferred from the date.
 * - An unpaid bill stays committed all month and is overdue after its due day.
 * - Periods are calendar months; an unpaid bill ends with its month (O5).
 */
export function billsThisMonth(
  bills: readonly RecurringBill[],
  payments: readonly BillPayment[],
  now: string,
): BillThisMonth[] {
  const month = monthKeyOf(now);
  const today = toIstDate(now).day;
  const paidFor = new Map(
    payments.filter(p => p.month === month).map(p => [p.billId, p]),
  );
  return bills
    .map(bill => {
      const dueDay = effectiveDueDay(bill.dueDay, month);
      const payment = paidFor.get(bill.id) ?? null;
      const status: BillStatus = payment
        ? 'paid'
        : today > dueDay
        ? 'overdue'
        : today === dueDay
        ? 'due_today'
        : 'upcoming';
      return {
        bill,
        dueDay,
        status,
        payment,
        difference: payment ? payment.actual - payment.expected : null,
      };
    })
    .sort(
      (a, b) =>
        ORDER[a.status] - ORDER[b.status] ||
        a.dueDay - b.dueDay ||
        a.bill.name.localeCompare(b.bill.name),
    );
}

/** Bills not yet marked paid this month: they're committed until they are. */
export function unpaidBills(rows: readonly BillThisMonth[]): RecurringBill[] {
  return rows.filter(r => r.status !== 'paid').map(r => r.bill);
}

/** Total still committed to unpaid bills this month (expected amounts). */
export function committedBillsTotal(rows: readonly BillThisMonth[]): Paise {
  return sumPaise(unpaidBills(rows).map(bill => bill.amount));
}
