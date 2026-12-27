import type { DailyAllowance } from '../../../core/dailyAllowance';
import { formatInr } from '../../../core/money';
import type { Paise } from '../../../core/types';
import { Pressable } from 'react-native';
import { AmountText, Card, ProgressBar, Text, useAppTheme } from '../../../ui';

interface DailyAllowanceCardProps {
  allowance: DailyAllowance;
  budgetUsedFraction: number;
  upcomingBillsTotal: Paise;
  /** Unpaid bills past their due day (F2): say so rather than hide them. */
  overdueBills?: number;
  hidden: boolean;
  /** Without a budget there is no safe-to-spend number, only a prompt. */
  hasBudget: boolean;
  onSetBudget: () => void;
}

/** The headline feature: how much the user can safely spend today. */
export function DailyAllowanceCard({
  allowance,
  budgetUsedFraction,
  upcomingBillsTotal,
  overdueBills = 0,
  hidden,
  hasBudget,
  onSetBudget,
}: DailyAllowanceCardProps) {
  const { spacing } = useAppTheme();
  if (!hasBudget) {
    // Without this, "budget ₹0" read as "Monthly budget used up — over by" the
    // whole month's spend, which is wrong and alarming for a new user.
    return (
      <Pressable
        onPress={onSetBudget}
        accessibilityRole="button"
        accessibilityLabel="Set a monthly budget to see what's safe to spend each day"
        testID="allowance-set-budget"
      >
        <Card style={{ gap: spacing.xs }}>
          <Text variant="label" tone="textMuted">
            Safe to spend today
          </Text>
          <Text variant="heading">Set a monthly budget</Text>
          <Text variant="caption" tone="accent">
            See what's safe to spend each day →
          </Text>
        </Card>
      </Pressable>
    );
  }
  const days = `${allowance.daysRemaining} day${
    allowance.daysRemaining === 1 ? '' : 's'
  } left`;
  const billsNote =
    upcomingBillsTotal > 0 && !hidden
      ? ` · after ${formatInr(upcomingBillsTotal)} in bills not marked paid`
      : '';
  const overdueNote =
    overdueBills > 0
      ? ` · ${overdueBills} bill${overdueBills === 1 ? '' : 's'} past due date`
      : '';
  const usedPercent = Math.round(budgetUsedFraction * 100);

  return (
    <Card style={{ gap: spacing.sm }}>
      {allowance.status === 'on_track' ? (
        <>
          <Text variant="label" tone="textMuted">
            Safe to spend today
          </Text>
          {/* One line, shrunk to fit at large font sizes; the full amount
              stays in the accessibility label. */}
          <AmountText
            paise={allowance.perDay}
            hidden={hidden}
            variant="display"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.5}
            testID="allowance-amount"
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
        {overdueNote}
      </Text>
    </Card>
  );
}
