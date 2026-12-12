import { monthAbbr } from '../../../core/dates';
import { formatInr } from '../../../core/money';
import type { MonthSpend } from '../../../core/summaries';
import { BarChart, Card, SectionHeader, Text, useAppTheme } from '../../../ui';

interface MonthlyOverviewCardProps {
  months: MonthSpend[];
  hidden: boolean;
}

export function MonthlyOverviewCard({
  months,
  hidden,
}: MonthlyOverviewCardProps) {
  const { spacing } = useAppTheme();
  const past = months.slice(0, -1);
  const average =
    past.length > 0
      ? Math.round(past.reduce((sum, m) => sum + m.expenses, 0) / past.length)
      : 0;
  const summary = months
    .map(
      m => `${monthAbbr(m.month)} ${hidden ? 'hidden' : formatInr(m.expenses)}`,
    )
    .join(', ');

  return (
    <Card style={{ gap: spacing.md }}>
      <SectionHeader title="Monthly spending" />
      <BarChart
        data={months.map((m, i) => ({
          key: m.month,
          label: monthAbbr(m.month),
          value: m.expenses,
          highlight: i === months.length - 1,
        }))}
        accessibilityLabel={`Spending per month: ${summary}`}
      />
      {!hidden && past.length > 0 ? (
        <Text variant="caption" tone="textMuted">
          {past.length}-month average: {formatInr(average)} · this month so far
          is highlighted
        </Text>
      ) : null}
    </Card>
  );
}
