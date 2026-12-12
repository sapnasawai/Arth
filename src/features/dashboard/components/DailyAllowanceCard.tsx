import type { DailyAllowance } from '../../../core/dailyAllowance';
import { formatInr } from '../../../core/money';
import type { Paise } from '../../../core/types';
import { AmountText, Card, ProgressBar, Text, useAppTheme } from '../../../ui';

interface DailyAllowanceCardProps {
  allowance: DailyAllowance;
  budgetUsedFraction: number;
  upcomingBillsTotal: Paise;
  hidden: boolean;
}

/** The headline feature: how much the user can safely spend today. */
export function DailyAllowanceCard({
  allowance,
  budgetUsedFraction,
  upcomingBillsTotal,
  hidden,
}: DailyAllowanceCardProps) {
  const { spacing } = useAppTheme();
  const days = `${allowance.daysRemaining} day${
    allowance.daysRemaining === 1 ? '' : 's'
  } left`;
  const billsNote =
    upcomingBillsTotal > 0 && !hidden
      ? ` · after ${formatInr(upcomingBillsTotal)} in upcoming bills`
      : '';
  const usedPercent = Math.round(budgetUsedFraction * 100);

  return (
    <Card style={{ gap: spacing.sm }}>
      {allowance.status === 'on_track' ? (
        <>
          <Text variant="label" tone="textMuted">
            Safe to spend today
          </Text>
          <AmountText
            paise={allowance.perDay}
            hidden={hidden}
            variant="display"
          />
        </>
      ) : (
        <>
          <Text variant="label" tone="negative">
            Monthly budget used up
          </Text>
          <Text variant="title" tone="negative">
            {allowance.overBy > 0 ? 'Over by ' : 'Nothing left to spend'}
            {allowance.overBy > 0 ? (
              <AmountText
                paise={allowance.overBy}
                hidden={hidden}
                variant="title"
                tone="negative"
              />
            ) : null}
          </Text>
        </>
      )}
      <ProgressBar
        value={budgetUsedFraction}
        tone={
          allowance.status === 'limit_reached'
            ? 'negative'
            : budgetUsedFraction > 0.85
            ? 'warning'
            : 'accent'
        }
        accessibilityLabel={`${usedPercent}% of monthly budget used, including upcoming bills`}
      />
      <Text variant="caption" tone="textMuted">
        {days}
        {billsNote}
      </Text>
    </Card>
  );
}
