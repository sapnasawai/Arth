import { recentMonthKeys, toIstDate } from '../../../core/dates';
import type { CategoryId, Paise, Transaction } from '../../../core/types';
import type {
  BillPayment,
  DashboardData,
  RecurringBill,
} from '../api/DashboardRepository';

// SYNTHETIC DATA ONLY. Names are deliberately generic and account numbers are
// masked placeholders; never replace these with real merchants or statements.

const rupees = (value: number): Paise => Math.round(value * 100);

// Omit applied to each member of the union, so `kind` still selects the right fields.
type NewTransaction = Transaction extends infer T
  ? T extends Transaction
    ? Omit<T, 'id' | 'accountId' | 'currency' | 'occurredAt'>
    : never
  : never;

export const MOCK_BILLS: RecurringBill[] = [
  {
    id: 'bill-rent',
    name: 'Rent',
    amount: rupees(18_000),
    dueDay: 5,
    categoryId: 'rent',
  },
  {
    id: 'bill-power',
    name: 'Electricity',
    amount: rupees(1_450),
    dueDay: 15,
    categoryId: 'bills',
  },
  {
    id: 'bill-phone',
    name: 'Mobile & internet',
    amount: rupees(999),
    dueDay: 20,
    categoryId: 'bills',
  },
  {
    id: 'bill-stream',
    name: 'Streaming plan',
    amount: rupees(649),
    dueDay: 25,
    categoryId: 'entertainment',
  },
];

const MERCHANTS: Record<Exclude<CategoryId, 'rent' | 'bills'>, string[]> = {
  food: ['Test Food Delivery', 'Corner Cafe', 'Test Biryani House'],
  groceries: ['Test Grocer', 'Daily Fresh Mart'],
  transport: ['Metro Card Recharge', 'Test Cab Co'],
  shopping: ['Test Online Store', 'Test Apparel'],
  entertainment: ['Test Cinema'],
  health: ['Test Pharmacy'],
  other: ['Test Merchant'],
};

/** Small seeded PRNG so the mock data is identical on every run and in tests. */
function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2 ** 31;
    return state / 2 ** 31;
  };
}

/** UTC instant for a given IST date at noon (well clear of the midnight boundary). */
function istNoon(monthKey: string, day: number): string {
  return `${monthKey}-${String(day).padStart(2, '0')}T12:00:00+05:30`;
}

/**
 * Six months of synthetic history ending at `now`. Deterministic for a given
 * `now`, and never contains transactions after it.
 */
export function buildMockDashboardData(now: string): DashboardData {
  const random = seededRandom(42);
  const today = toIstDate(now);
  const months = recentMonthKeys(now, 6);
  const transactions: Transaction[] = [];
  const billPayments: BillPayment[] = [];
  let id = 0;
  const nextId = () => `mock-${++id}`;

  months.forEach((month, monthIndex) => {
    const isCurrent = monthIndex === months.length - 1;
    const lastDay = isCurrent ? today.day : 28;
    const add = (day: number, tx: NewTransaction) => {
      if (day > lastDay) {
        return;
      }
      transactions.push({
        ...tx,
        id: nextId(),
        accountId: 'acc-savings',
        currency: 'INR',
        occurredAt: istNoon(month, day),
      });
    };

    add(1, {
      kind: 'income',
      amount: rupees(85_000),
      source: 'Test Employer Pvt Ltd',
    });
    for (const bill of MOCK_BILLS) {
      const before = transactions.length;
      add(bill.dueDay, {
        kind: 'expense',
        amount: bill.amount,
        categoryId: bill.categoryId,
        merchant: bill.name,
      });
      // Bills paid this month are marked paid, as a user would (F2).
      if (isCurrent && transactions.length > before) {
        billPayments.push({
          billId: bill.id,
          month,
          transactionId: transactions[transactions.length - 1].id,
          expected: bill.amount,
          actual: bill.amount,
        });
      }
    }
    for (let day = 2; day <= 28; day += 2) {
      const categories = Object.keys(MERCHANTS) as (keyof typeof MERCHANTS)[];
      const categoryId = categories[Math.floor(random() * categories.length)];
      const names = MERCHANTS[categoryId];
      add(day, {
        kind: 'expense',
        categoryId,
        merchant: names[Math.floor(random() * names.length)],
        amount: rupees(150 + Math.floor(random() * 2_350)),
      });
    }
    if (monthIndex === months.length - 2) {
      add(18, {
        kind: 'refund',
        categoryId: 'shopping',
        merchant: 'Test Online Store',
        amount: rupees(1_299),
      });
    }
  });

  return {
    accounts: [
      {
        id: 'acc-savings',
        name: 'Savings ••0000',
        kind: 'bank',
        currency: 'INR',
        balance: rupees(1_12_480),
      },
      {
        id: 'acc-cash',
        name: 'Cash',
        kind: 'cash',
        currency: 'INR',
        balance: rupees(3_200),
      },
      {
        id: 'acc-wallet',
        name: 'UPI wallet',
        kind: 'wallet',
        currency: 'INR',
        balance: rupees(1_850),
      },
      {
        id: 'acc-card',
        name: 'Credit card ••0000',
        kind: 'credit_card',
        currency: 'INR',
        balance: rupees(14_360),
      },
    ],
    transactions,
    monthlyBudget: rupees(45_000),
    recurringBills: MOCK_BILLS,
    billPayments,
  };
}
