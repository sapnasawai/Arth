/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Dimensions, StyleSheet, Text } from 'react-native';
import { ThemeProvider } from '../../../ui';
import type { DashboardData } from '../api/DashboardRepository';
import type { Transaction } from '../../../core/types';
import { DashboardView } from '../screens/DashboardScreen';

// 12 Dec 2026, 14:00 IST → 20 days left.
const NOW = '2026-12-12T08:30:00Z';

const base = { accountId: 'acc-test', currency: 'INR' } as const;
const spend = (
  id: string,
  amount: number,
  occurredAt: string,
): Transaction => ({
  ...base,
  id,
  kind: 'expense',
  amount,
  categoryId: 'groceries',
  merchant: 'Test Mart',
  occurredAt,
});

function data(overrides: Partial<DashboardData> = {}): DashboardData {
  return {
    accounts: [
      {
        id: 'acc-test',
        name: 'Test Bank',
        kind: 'bank',
        currency: 'INR',
        balance: 25_105_00,
      },
    ],
    // (12,900 budget) ÷ 20 days = ₹645 a day.
    monthlyBudget: 12_900_00,
    transactions: [spend('t1', 245_00, '2026-12-12T04:10:00Z')],
    recurringBills: [],
    billPayments: [],
    ...overrides,
  };
}

const mounted: ReactTestRenderer.ReactTestRenderer[] = [];
afterEach(async () => {
  await ReactTestRenderer.act(async () => {
    mounted.splice(0).forEach(r => r.unmount());
  });
});

async function render(
  d: DashboardData,
  props: Partial<React.ComponentProps<typeof DashboardView>> = {},
  scheme: 'light' | 'dark' = 'light',
) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme={scheme}>
        <DashboardView
          repository={{ getDashboardData: async () => d }}
          getNow={() => NOW}
          onSeeAllTransactions={jest.fn()}
          {...props}
        />
      </ThemeProvider>,
    );
  });
  mounted.push(r);
  return r;
}

type Node = ReactTestRenderer.ReactTestInstance;
const deepText = (node: Node): string =>
  node.children
    .map(child => (typeof child === 'string' ? child : deepText(child)))
    .join('');
const insideText = (node: Node): boolean =>
  node.parent !== null &&
  (node.parent.type === Text || insideText(node.parent));

/** Each outermost Text's full content, nested amounts included. */
const textOf = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root
    .findAllByType(Text)
    .filter(t => !insideText(t))
    .map(deepText)
    .join('\n');

const arc = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.find(
    n => n.props.testID === 'pocket-arc' && n.props.accessibilityRole,
  );

const pressable = (r: ReactTestRenderer.ReactTestRenderer, id: string) =>
  r.root.find(
    n => n.props.testID === id && typeof n.props.onPress === 'function',
  );

describe('Home — today’s pocket', () => {
  it('shows what is left of today’s allowance and what was spent today', async () => {
    const r = await render(data());
    const text = textOf(r);
    expect(text).toContain('Left today');
    expect(text).toContain('₹400'); // 645 − 245
    expect(text).toContain('of ₹645');
    expect(text).toContain("You've spent ₹245 today");
    expect(text).toContain('Refills at midnight');
    expect(arc(r).props.accessibilityLabel).toBe(
      'Left to spend today: ₹400 of ₹645',
    );
    expect(arc(r).props.accessibilityValue).toMatchObject({ now: 62 });
  });

  it('empties the arc and says how far over today’s limit', async () => {
    const r = await render(
      data({ transactions: [spend('t1', 800_00, '2026-12-12T04:10:00Z')] }),
    );
    expect(textOf(r)).toContain('₹155 over today’s limit');
    expect(arc(r).props.accessibilityValue).toEqual({
      text: '₹155 over today’s limit',
    });
    // Nothing left, never a negative "left".
    expect(arc(r).props.accessibilityLabel).toBe(
      'Left to spend today: ₹0 of ₹645',
    );
  });

  it('spreads a refund beyond today’s spending over the month, never inflating today', async () => {
    const r = await render(
      data({
        transactions: [
          {
            ...base,
            id: 'r1',
            kind: 'refund',
            amount: 100_00,
            categoryId: 'shopping',
            merchant: 'Test Online Store',
            occurredAt: '2026-12-12T04:10:00Z',
          },
        ],
      }),
    );
    const text = textOf(r);
    // (12,900 + 100) ÷ 20 = ₹650: a fuller day, never "₹745 of ₹645".
    expect(text).toContain('Nothing spent yet today');
    expect(text).toContain('of ₹650');
    expect(arc(r).props.accessibilityLabel).toBe(
      'Left to spend today: ₹650 of ₹650',
    );
  });

  it('never overstates: "left" rounds down and "over" rounds up to the rupee', async () => {
    // ₹0.40 spent: ₹644.60 left shows as ₹644, not ₹645.
    const under = await render(
      data({ transactions: [spend('t1', 40, '2026-12-12T04:10:00Z')] }),
    );
    expect(arc(under).props.accessibilityLabel).toBe(
      'Left to spend today: ₹644 of ₹645',
    );
    // One paisa over reads "₹1 over", never "₹0 over".
    const over = await render(
      data({ transactions: [spend('t1', 645_01, '2026-12-12T04:10:00Z')] }),
    );
    expect(textOf(over)).toContain('₹1 over today’s limit');
  });

  it('says "refunded" on the spent tile when refunds outweigh spending', async () => {
    const r = await render(
      data({
        transactions: [
          {
            ...base,
            id: 'r1',
            kind: 'refund',
            amount: 500_00,
            categoryId: 'shopping',
            merchant: 'Test Online Store',
            occurredAt: '2026-12-03T04:10:00Z',
          },
        ],
      }),
    );
    const text = textOf(r);
    expect(text).toContain('₹500 refunded');
    expect(text).not.toMatch(/[-−]₹500/);
  });

  it('masks every amount, keeping the arc', async () => {
    const r = await render(data(), { hideAmountsByDefault: true });
    expect(textOf(r)).not.toMatch(/₹\d/);
    expect(arc(r).props.accessibilityLabel).toBe(
      'Left to spend today, amount hidden',
    );
    // The visible arc keeps its shape, but screen readers get no "62% left":
    // with the allowance known from elsewhere, the share gives the amount away.
    expect(arc(r).props.accessibilityValue).toBeUndefined();
  });

  // A nested AmountText's own label is ignored inside a parent Text (or an
  // accessible tile), so each parent must say its sentence itself.
  const labels = (r: ReactTestRenderer.ReactTestRenderer) =>
    r.root
      .findAll(n => typeof n.props.accessibilityLabel === 'string')
      .map(n => n.props.accessibilityLabel as string);

  it('gives sentences with nested amounts a spoken label', async () => {
    const r = await render(data());
    const all = labels(r);
    expect(all).toContain("You've spent ₹245 today");
    expect(all).toContain('of ₹645');
    expect(all).toContain('Spent this month, ₹245, of ₹12,900 budget');
  });

  it('never reads the mask’s bullets when amounts are hidden', async () => {
    const r = await render(data(), { hideAmountsByDefault: true });
    const all = labels(r);
    expect(all).toContain("You've spent amount hidden today");
    expect(all).toContain(
      'Spent this month, amount hidden, of amount hidden budget',
    );
    expect(all.join('\n')).not.toMatch(/₹\s?\d|•/);
  });

  it('says the monthly budget is used up instead of drawing a pocket', async () => {
    const r = await render(
      data({
        transactions: [spend('t1', 13_000_00, '2026-12-03T04:10:00Z')],
      }),
    );
    const text = textOf(r);
    expect(text).toContain('Monthly budget used up');
    expect(text).toContain('Over by ₹100');
    expect(
      r.root.find(
        n => n.props.accessibilityLabel === 'Over by ₹100' && n.type === Text,
      ),
    ).toBeTruthy();
    expect(
      r.root.find(
        n =>
          n.type === Text &&
          n.props.accessibilityRole === 'header' &&
          deepText(n) === 'Monthly budget used up',
      ),
    ).toBeTruthy();
    expect(r.root.findAll(n => n.props.testID === 'pocket-arc')).toHaveLength(
      0,
    );
  });

  it('offers to set a budget when there is none', async () => {
    const onSetBudget = jest.fn();
    const r = await render(data({ monthlyBudget: 0 }), { onSetBudget });
    expect(textOf(r)).toContain(
      "Set a monthly budget to see what's safe to spend today",
    );
    await ReactTestRenderer.act(async () =>
      pressable(r, 'allowance-set-budget').props.onPress(),
    );
    expect(onSetBudget).toHaveBeenCalledTimes(1);
  });
});

describe('Home — tiles, bills and recent', () => {
  it('opens Accounts from the balance tile', async () => {
    const onOpenAccounts = jest.fn();
    const r = await render(data(), { onOpenAccounts });
    const tile = pressable(r, 'open-accounts');
    expect(tile.props.accessibilityLabel).toBe(
      'Balance, estimated, ₹25,105 across 1 account. Manage accounts',
    );
    await ReactTestRenderer.act(async () => tile.props.onPress());
    expect(onOpenAccounts).toHaveBeenCalledTimes(1);
  });

  it('shows spent this month against the budget', async () => {
    const text = textOf(await render(data()));
    expect(text).toContain('Spent this month');
    expect(text).toContain('of ₹12,900 budget');
  });

  it('says what is held back for unpaid bills, overdue ones in words, and opens Bills', async () => {
    const onOpenBills = jest.fn();
    const r = await render(
      data({
        recurringBills: [
          {
            id: 'b1',
            name: 'Rent',
            amount: 1_000_00,
            dueDay: 5,
            categoryId: 'rent',
          },
          {
            id: 'b2',
            name: 'Streaming plan',
            amount: 500_00,
            dueDay: 25,
            categoryId: 'entertainment',
          },
        ],
      }),
      { onOpenBills },
    );
    expect(textOf(r)).toContain(
      '₹1,500 held back for 2 bills not marked paid · 1 bill past due date',
    );
    await ReactTestRenderer.act(async () =>
      pressable(r, 'bills-held-back').props.onPress(),
    );
    expect(onOpenBills).toHaveBeenCalledTimes(1);
  });

  it('hides the bills line when every bill is paid', async () => {
    const r = await render(data());
    expect(
      r.root.findAll(n => n.props.testID === 'bills-held-back'),
    ).toHaveLength(0);
  });

  it('lists today’s spends with a time and income with a "+"', async () => {
    const r = await render(
      data({
        transactions: [
          spend('t1', 120_00, '2026-12-12T04:10:00Z'), // 9:40 am IST
          {
            ...base,
            id: 'i1',
            kind: 'income',
            amount: 500_00,
            source: 'Test Employer',
            occurredAt: '2026-12-10T06:30:00Z',
          },
        ],
      }),
    );
    const text = textOf(r);
    expect(text).toContain('Groceries · 9:40 am');
    expect(text).toContain('−₹120'); // a true minus, not a hyphen
    expect(text).toContain('Income · 10 Dec');
    expect(text).toContain('+\n₹500');
  });

  it('stacks the tiles at large text sizes', async () => {
    const window = Dimensions.get('window');
    const tilesAt = async (fontScale: number) => {
      Dimensions.set({ window: { ...window, fontScale } });
      try {
        const r = await render(data());
        const direction = StyleSheet.flatten(
          r.root.find(
            n => n.props.testID === 'month-tiles' && typeof n.type === 'string',
          ).props.style,
        ).flexDirection;
        await ReactTestRenderer.act(async () => {
          mounted.splice(0).forEach(m => m.unmount());
        });
        return direction;
      } finally {
        Dimensions.set({ window });
      }
    };
    expect(await tilesAt(1)).toBe('row');
    expect(await tilesAt(2)).toBe('column');
  });

  it('renders in dark mode', async () => {
    const r = await render(data(), {}, 'dark');
    expect(textOf(r)).toContain('Left today');
  });
});
