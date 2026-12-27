import { StyleSheet, View } from 'react-native';
import type { MonthlyTotals } from '../../../core/summaries';
import { AmountText, Card, Text, useAppTheme } from '../../../ui';

interface IncomeExpenseCardProps {
  totals: MonthlyTotals;
  hidden: boolean;
}

// Each amount gets half the card. At large font sizes a six-figure amount
// would break mid-number, so it stays on one line and shrinks to fit; the
// full amount stays in the accessibility label.
const FIT_ONE_LINE = {
  numberOfLines: 1,
  adjustsFontSizeToFit: true,
  minimumFontScale: 0.5,
} as const;

export function IncomeExpenseCard({ totals, hidden }: IncomeExpenseCardProps) {
  const { spacing } = useAppTheme();
  return (
    <Card style={[styles.row, { gap: spacing.lg }]}>
      <View style={styles.column}>
        <Text variant="label" tone="textMuted">
          Income this month
        </Text>
        <AmountText
          paise={totals.income}
          hidden={hidden}
          variant="title"
          tone="positive"
          {...FIT_ONE_LINE}
          testID="income-amount"
        />
      </View>
      <View style={styles.column}>
        <Text variant="label" tone="textMuted">
          Spent this month
        </Text>
        <AmountText
          paise={totals.expenses}
          hidden={hidden}
          variant="title"
          {...FIT_ONE_LINE}
          testID="spent-amount"
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  column: { flex: 1 },
});
