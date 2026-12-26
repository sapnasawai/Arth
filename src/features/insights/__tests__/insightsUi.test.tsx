/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import type { Insight } from '../../../core/insights';
import type { Transaction } from '../../../core/types';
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

describe('MonthlySummaryView', () => {
  const tx = (
    id: string,
    amount: number,
    day: string,
    kind: 'expense' | 'income' = 'expense',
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
          categoryId: 'food',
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

    const nov = r.root.find(
      n =>
        n.props.accessibilityRole === 'radio' &&
        n.props.accessibilityLabel === 'Nov' &&
        n.props.onPress,
    );
    await ReactTestRenderer.act(async () => nov.props.onPress());
    expect(text()).toContain('Nov 2026');
    expect(text()).not.toContain('Left over'); // no income logged in November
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
    const { text } = await mount(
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
  });
});
