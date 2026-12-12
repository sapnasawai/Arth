import { StyleSheet, View } from 'react-native';
import type { MonthlyTotals } from '../../../core/summaries';
import { AmountText, Card, Text, useAppTheme } from '../../../ui';

interface IncomeExpenseCardProps {
  totals: MonthlyTotals;
  hidden: boolean;
}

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
        />
      </View>
      <View style={styles.column}>
        <Text variant="label" tone="textMuted">
          Spent this month
        </Text>
        <AmountText paise={totals.expenses} hidden={hidden} variant="title" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  column: { flex: 1 },
});
