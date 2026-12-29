/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import type { Insight } from '../../../core/insights';
import type { CategoryId, Transaction } from '../../../core/types';
import { ThemeProvider } from '../../../ui';
import { InsightsCard } from '../components/InsightsCard';
import { insightText } from '../insightText';
import { MonthlySummaryView } from '../screens/MonthlySummaryScreen';

// 15 Dec 2026, 14:00 IST. Synthetic data only.
const NOW = '2026-12-15T08:30:00Z';

const INSIGHTS: Insight[] = [
  {
    kind: 'category_change',
    categoryId: 'food',
    thisMonth: 3_000_00,
    lastMonthSameDays: 2_000_00,
    changePercent: 50,
  },
  { kind: 'small_spends', count: 23, total: 1_240_00 },
  {
    kind: 'frequent_merchant',
    merchant: 'Test Chai Stall',
    count: 12,
    total: 480_00,
  },
];

async function mount(element: React.ReactElement) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">{element}</ThemeProvider>,
    );
  });
  const text = () =>
    r.root
      .findAllByType(Text)
      .map(t => [t.props.children].flat().join(''))
      .join('\n');
  return { r, text };
}

describe('insightText', () => {
  it('writes each insight in plain language', () => {
    expect(insightText(INSIGHTS[0])).toBe(
      'Food & dining: 50% more than by this time last month (₹3,000 vs ₹2,000).',
    );
    expect(insightText(INSIGHTS[1])).toBe(
      'Small spends under ₹100 add up: ₹1,240 across 23 spends this month.',
    );
    expect(insightText(INSIGHTS[2])).toBe(
      'You spent at Test Chai Stall 12 times this month (₹480).',
    );
    expect(
      insightText({ ...INSIGHTS[0], changePercent: -30 } as Insight),
    ).toContain('30% less');
  });

  it('masks amounts when amounts are hidden', () => {
    expect(insightText(INSIGHTS[1], true)).not.toContain('₹1,240');
  });
});

describe('InsightsCard', () => {
  it('shows insights with their provenance and links to the summary', async () => {
    const onOpenSummary = jest.fn();
    const { r, text } = await mount(
      <InsightsCard
        insights={INSIGHTS}
        hidden={false}
        onOpenSummary={onOpenSummary}
      />,
    );
    expect(text()).toContain('Small spends under ₹100');
    expect(text()).toContain("Based on what you've logged.");
    await ReactTestRenderer.act(async () =>
      r.root
        .find(n => n.props.testID === 'open-summary' && n.props.onPress)
        .props.onPress(),
    );
    expect(onOpenSummary).toHaveBeenCalled();
  });

  it('explains what will appear when there is nothing yet', async () => {
    const { text } = await mount(
      <InsightsCard insights={[]} hidden={false} onOpenSummary={jest.fn()} />,
    );
    expect(text()).toContain('Log a few more spends');
  });
});

type Renderer = ReactTestRenderer.ReactTestRenderer;
const press = (r: Renderer, testID: string) =>
  r.root
    .find(n => n.props.testID === testID && n.props.onPress)
    .props.onPress();
const title = (r: Renderer) =>
  r.root.findAllByType(Text).find(t => t.props.testID === 'month-title')?.props
    .children;

describe('MonthlySummaryView', () => {
  const tx = (
    id: string,
    amount: number,
    day: string,
    kind: 'expense' | 'refund' | 'income' = 'expense',
    categoryId: CategoryId = 'food',
  ): Transaction =>
    kind === 'income'
      ? {
          id,
          accountId: 'bank',
          currency: 'INR',
          kind,
          amount,
          source: 'Test Employer',
          occurredAt: `${day}T06:00:00Z`,
        }
      : {
          id,
          accountId: 'bank',
          currency: 'INR',
          kind,
          amount,
          categoryId,
          merchant: 'Test Merchant',
          occurredAt: `${day}T06:00:00Z`,
        };

  it('shows this month against the same days, and switches to a past month', async () => {
    const transactions = [
      tx('i1', 50_000_00, '2026-12-01', 'income'),
      tx('e1', 1_200_00, '2026-12-05'),
      tx('e2', 800_00, '2026-11-05'),
      tx('e3', 5_000_00, '2026-11-25'), // after the 15th: not in "the same days"
    ];
    const { r, text } = await mount(
      <MonthlySummaryView transactions={transactions} now={NOW} />,
    );
    expect(text()).toContain('Dec 2026 so far');
    expect(text()).toContain('Left over');
    expect(text()).toContain('₹48,800');
    expect(text()).toContain('₹400 more than the same days last month');

    await ReactTestRenderer.act(async () => press(r, 'month-previous'));
    expect(text()).toContain('Nov 2026');
    expect(text()).not.toContain('Nov 2026 so far');
    expect(text()).not.toContain('Left over'); // no income logged in November
  });

  it('steps between months, never past the first record or into the future', async () => {
    const { r, text } = await mount(
      <MonthlySummaryView
        transactions={[
          tx('e1', 100_00, '2026-12-05'),
          tx('e2', 200_00, '2026-10-05'),
        ]}
        now={NOW}
      />,
    );
    const button = (id: string) =>
      r.root.find(n => n.props.testID === id && n.props.onPress);
    expect(button('month-next').props.disabled).toBe(true);
    await ReactTestRenderer.act(async () => press(r, 'month-previous'));
    await ReactTestRenderer.act(async () => press(r, 'month-previous'));
    expect(title(r)).toBe('Oct 2026');
    expect(button('month-previous').props.disabled).toBe(true);
    expect(button('month-next').props.disabled).toBe(false);
    expect(text()).toContain('Highest: 5 Oct, ₹200');
    await ReactTestRenderer.act(async () => press(r, 'month-next'));
    expect(title(r)).toBe('Nov 2026');
    expect(text()).toContain('No spending logged for this month.');
    expect(text()).toContain('No spending logged on any day yet');
  });

  it('tells screen-reader users which month they stepped to', async () => {
    const spoken = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
    // React Native's jest setup already mocks this; drop earlier tests' calls.
    spoken.mockClear();
    const { r } = await mount(
      <MonthlySummaryView
        transactions={[tx('e1', 100_00, '2026-10-05')]}
        now={NOW}
      />,
    );
    // Nothing on first render: the screen title is read anyway.
    expect(spoken).not.toHaveBeenCalled();
    await ReactTestRenderer.act(async () => press(r, 'month-previous'));
    expect(spoken).toHaveBeenCalledWith('Nov 2026');
    spoken.mockRestore();
  });

  it('draws category bars with amounts, shares and screen-reader labels', async () => {
    const { r, text } = await mount(
      <MonthlySummaryView
        transactions={[
          tx('e1', 300_00, '2026-12-02'),
          tx('e2', 100_00, '2026-12-03', 'expense', 'transport'),
          tx('e3', 500_00, '2026-12-04', 'expense', 'shopping'),
          tx('r1', 800_00, '2026-12-06', 'refund', 'shopping'),
        ]}
        now={NOW}
      />,
    );
    expect(text()).toContain('75% of spending · none the same days last month');
    const food = r.root.find(n => n.props.testID === 'category-food');
    expect(food.props.accessibilityLabel).toBe(
      'Food & dining, ₹300, 75% of spending · none the same days last month',
    );
    const bar = (id: string) =>
      r.root.find(
        n => n.props.testID === `category-bar-${id}` && n.props.style,
      );
    expect(StyleSheet.flatten(bar('food').props.style).width).toBe('100%');
    // A net refund: an empty track and the word "refunded", never a negative bar.
    expect(StyleSheet.flatten(bar('shopping').props.style).width).toBe('0%');
    const shopping = r.root.find(n => n.props.testID === 'category-shopping');
    expect(shopping.props.accessibilityLabel).toBe(
      'Shopping, net refund, ₹300 refunded',
    );
    expect(text()).not.toMatch(/[-−]₹/);
  });

  it('describes the daily strip and the six-month trend in words', async () => {
    const { r, text } = await mount(
      <MonthlySummaryView
        transactions={[
          tx('i1', 50_000_00, '2026-11-01', 'income'),
          tx('e1', 300_00, '2026-12-02'),
          tx('e2', 1_200_00, '2026-12-12'),
          tx('e3', 900_00, '2026-11-20'),
        ]}
        now={NOW}
      />,
    );
    expect(text()).toContain('Highest: 12 Dec, ₹1,200');
    const daily = r.root.find(n => n.props.testID === 'daily-chart');
    expect(daily.props.accessibilityLabel).toBe(
      'Daily spending, Dec 2026 so far. Highest: 12 Dec, ₹1,200. Spent on 2 of 15 days. Average ₹100 a day.',
    );
    const trend = r.root.find(n => n.props.testID === 'trend-chart');
    expect(trend.props.accessibilityLabel).toContain('Nov 2026 ₹900');
    expect(trend.props.accessibilityLabel).toContain('Dec 2026 ₹1,500');
    expect(text()).toContain('+₹50,000');
    expect(
      r.root.find(
        n =>
          n.props.accessibilityLabel === 'Nov 2026: spent ₹900, income ₹50,000',
      ),
    ).toBeTruthy();
  });

  it('words the comparison honestly when last month had no spends, only refunds, or a clamped window', async () => {
    const empty = await mount(
      <MonthlySummaryView
        transactions={[tx('e1', 100_00, '2026-12-05')]}
        now={NOW}
      />,
    );
    expect(empty.text()).toContain(
      'No spending logged over the same days last month.',
    );

    const refunded = await mount(
      <MonthlySummaryView
        transactions={[
          tx('e1', 300_00, '2026-12-05'),
          tx('r1', 200_00, '2026-11-05', 'refund'),
        ]}
        now={NOW}
      />,
    );
    expect(refunded.text()).toContain(
      '₹200 refunded over the same days last month.',
    );
    // The category was a net refund last time: no "none last month".
    expect(
      refunded.r.root.find(n => n.props.testID === 'category-food').props
        .accessibilityLabel,
    ).toBe(
      'Food & dining, ₹300, 100% of spending · ₹200 refunded over the same days last month',
    );

    // 31 March 2027 compares all 28 days of February.
    const clamped = await mount(
      <MonthlySummaryView
        transactions={[
          tx('e1', 300_00, '2027-03-05'),
          tx('e2', 100_00, '2027-02-27'),
        ]}
        now="2027-03-31T10:00:00Z"
      />,
    );
    expect(clamped.text()).toContain('₹200 more than all of Feb');
  });

  it('shows "<1%" instead of 0% for a tiny but real share', async () => {
    const { text } = await mount(
      <MonthlySummaryView
        transactions={[
          tx('e1', 50_000_00, '2026-12-05'),
          tx('e2', 10_00, '2026-12-06', 'expense', 'transport'),
        ]}
        now={NOW}
      />,
    );
    expect(text()).toContain('<1% of spending');
    expect(text()).toContain('100% of spending');
    expect(text()).not.toMatch(/(^|[^\d])0% of spending/m);
  });

  it('falls back to the current month if the clock moves back a month', async () => {
    const transactions = [tx('e1', 100_00, '2026-11-05')];
    const { r } = await mount(
      <MonthlySummaryView transactions={transactions} now={NOW} />,
    );
    expect(title(r)).toBe('Dec 2026');
    await ReactTestRenderer.act(async () =>
      r.update(
        <ThemeProvider scheme="light">
          <MonthlySummaryView
            transactions={transactions}
            now="2026-11-20T08:30:00Z"
          />
        </ThemeProvider>,
      ),
    );
    expect(title(r)).toBe('Nov 2026');
  });

  it('never claims overspending when no income has been logged', async () => {
    const { text } = await mount(
      <MonthlySummaryView
        transactions={[tx('e1', 4_000_00, '2026-12-05')]}
        now={NOW}
      />,
    );
    expect(text()).not.toMatch(/^Income$/m); // no Income row
    expect(text()).not.toContain('Spent more than came in');
    expect(text()).toContain('₹4,000');
    expect(text()).toContain('Log income'); // says how to get the full picture
  });

  it('shows income and left over once income is logged, without the hint', async () => {
    const { text } = await mount(
      <MonthlySummaryView
        transactions={[
          tx('i1', 50_000_00, '2026-12-01', 'income'),
          tx('e1', 4_000_00, '2026-12-05'),
        ]}
        now={NOW}
      />,
    );
    expect(text()).toMatch(/^Income$/m);
    expect(text()).toContain('Left over');
    expect(text()).toContain('₹46,000');
    expect(text()).not.toContain('Log income');
  });

  it('masks every amount when Hide amounts is on', async () => {
    const { r, text } = await mount(
      <MonthlySummaryView
        transactions={[
          tx('i1', 50_000_00, '2026-12-01', 'income'),
          tx('e1', 1_200_00, '2026-12-05'),
        ]}
        now={NOW}
        hidden
      />,
    );
    expect(text()).not.toMatch(/₹[\d,]+/);
    expect(text()).toContain('₹ ••••');
    const labels = r.root
      .findAll(n => typeof n.props.accessibilityLabel === 'string')
      .map(n => n.props.accessibilityLabel as string);
    expect(labels.join('\n')).not.toMatch(/₹[\d,]+/);
    expect(labels).toContain(
      'Food & dining, ₹ ••••, 100% of spending · none the same days last month',
    );
  });
});
