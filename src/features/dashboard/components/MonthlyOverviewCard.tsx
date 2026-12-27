import { monthAbbr } from '../../../core/dates';
import { formatInr } from '../../../core/money';
import type { MonthSpend } from '../../../core/summaries';
import { BarChart, Card, SectionHeader, Text, useAppTheme } from '../../../ui';

interface MonthlyOverviewCardProps {
  months: MonthSpend[];
  hidden: boolean;
  /** Opens the analytics (monthly summary) screen. */
  onOpenDetails?: () => void;
}

export function MonthlyOverviewCard({
  months,
  hidden,
  onOpenDetails,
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
      <SectionHeader
        title="Monthly spending"
        actionLabel={onOpenDetails ? 'Details ›' : undefined}
        onAction={onOpenDetails}
        actionAccessibilityLabel="Open monthly spending details"
      />
      <BarChart
        data={months.map((m, i) => ({
          key: m.month,
          label: monthAbbr(m.month),
          value: m.expenses,
          highlight: i === months.length - 1,
        }))}
        accessibilityLabel={`Spending per month: ${summary}`}
      />
      {months.every(m => m.expenses === 0) ? (
        // A new user: an "average: ₹0" line would read as a real figure.
        <Text variant="caption" tone="textMuted" testID="monthly-empty">
          Your spending per month will build up here as you log it.
        </Text>
      ) : !hidden && past.length > 0 ? (
        <Text variant="caption" tone="textMuted">
          {past.length}-month average: {formatInr(average)} · this month so far
          is highlighted
        </Text>
      ) : null}
    </Card>
  );
}
