/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import type {
  DashboardData,
  DashboardRepository,
} from '../api/DashboardRepository';
import { useDashboard, type DashboardState } from '../hooks/useDashboard';
import { buildMockDashboardData } from '../mocks/mockDashboardData';
import { buildDashboardModel } from '../model/buildDashboardModel';

// 12 Dec 2026, 14:00 IST.
const NOW = '2026-12-12T08:30:00Z';

describe('buildMockDashboardData', () => {
  const data = buildMockDashboardData(NOW);

  it('is deterministic for the same "now"', () => {
    expect(buildMockDashboardData(NOW)).toEqual(data);
  });

  it('never contains future transactions or non-integer amounts', () => {
    for (const tx of data.transactions) {
      expect(Date.parse(tx.occurredAt)).toBeLessThanOrEqual(Date.parse(NOW));
      expect(Number.isSafeInteger(tx.amount) && tx.amount > 0).toBe(true);
    }
  });

  it('uses only the masked placeholder for account numbers', () => {
    for (const account of data.accounts) {
      // "••0000" is the agreed fake suffix; any other 4-digit run could be real.
      expect(account.name.replace('••0000', '')).not.toMatch(/\d{4}/);
    }
  });
});

describe('buildDashboardModel', () => {
  const data: DashboardData = {
    accounts: [
      {
        id: 'a',
        name: 'Test',
        kind: 'bank',
        currency: 'INR',
        balance: 50_000_00,
      },
      {
        id: 'c',
        name: 'Card',
        kind: 'credit_card',
        currency: 'INR',
        balance: 5_000_00,
      },
    ],
    transactions: [
      {
        id: '1',
        accountId: 'a',
        currency: 'INR',
        kind: 'income',
        amount: 80_000_00,
        source: 'Test Employer',
        occurredAt: '2026-12-01T06:00:00Z',
      },
      {
        id: '2',
        accountId: 'a',
        currency: 'INR',
        kind: 'expense',
        amount: 10_000_00,
        categoryId: 'food',
        merchant: 'Test Merchant',
        occurredAt: '2026-12-10T06:00:00Z',
      },
    ],
    monthlyBudget: 40_000_00,
    recurringBills: [
      // Day 5's bill was marked paid; day 20's is still to come.
      {
        id: 'b1',
        name: 'Past bill',
        amount: 1_000_00,
        dueDay: 5,
        categoryId: 'bills',
      },
      {
        id: 'b2',
        name: 'Upcoming bill',
        amount: 2_000_00,
        dueDay: 20,
        categoryId: 'bills',
      },
    ],
    billPayments: [
      {
        billId: 'b1',
        month: '2026-12',
        transactionId: 'paid-b1',
        expected: 1_000_00,
        actual: 1_000_00,
      },
    ],
  };

  it('keeps an unpaid bill committed after its due day, and counts it overdue (F2)', () => {
    const model = buildDashboardModel({ ...data, billPayments: [] }, NOW);
    expect(model.upcomingBillsTotal).toBe(3_000_00);
    expect(model.overdueBills).toBe(1);
  });

  it('derives every dashboard number from the raw data', () => {
    const model = buildDashboardModel(data, NOW);

    expect(model.balances).toEqual({
      available: 50_000_00,
      creditCardDue: 5_000_00,
      creditCardCredit: 0,
    });
    expect(model.thisMonth).toEqual({ income: 80_000_00, expenses: 10_000_00 });
    expect(model.upcomingBills.map(b => b.id)).toEqual(['b2']);
    // (40,000 − 10,000 − 2,000) ÷ 20 days left (12th–31st) = ₹1,400/day.
    expect(model.allowance).toEqual({
      status: 'on_track',
      perDay: 1_400_00,
      remainingThisMonth: 28_000_00,
      daysRemaining: 20,
    });
    expect(model.budgetUsedFraction).toBeCloseTo(0.3);
    expect(model.topCategories).toEqual([
      { categoryId: 'food', amount: 10_000_00 },
    ]);
    expect(model.monthly).toHaveLength(6);
    expect(model.recent.map(t => t.id)).toEqual(['2', '1']);
  });

  it('treats a ₹0 budget as fully used', () => {
    const model = buildDashboardModel({ ...data, monthlyBudget: 0 }, NOW);
    expect(model.budgetUsedFraction).toBe(1);
    expect(model.allowance.status).toBe('limit_reached');
  });
});

describe('useDashboard', () => {
  let latest: { state: DashboardState; reload: () => Promise<void> };

  function Probe({ repo }: { repo: DashboardRepository }) {
    latest = useDashboard(repo, getNow);
    return null;
  }
  const getNow = () => NOW;

  it('goes from loading to ready, and from error to ready on retry', async () => {
    const getDashboardData = jest
      .fn<Promise<DashboardData>, []>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(buildMockDashboardData(NOW));
    const repo = { getDashboardData };

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<Probe repo={repo} />);
    });
    expect(latest.state.status).toBe('error');

    await ReactTestRenderer.act(() => latest.reload());
    expect(latest.state.status).toBe('ready');
    expect(getDashboardData).toHaveBeenCalledTimes(2);

    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});
