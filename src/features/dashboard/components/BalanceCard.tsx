import { StyleSheet, View } from 'react-native';
import type { BalanceSummary } from '../../../core/summaries';
import { AmountText, Card, Text, useAppTheme } from '../../../ui';

interface BalanceCardProps {
  balances: BalanceSummary;
  accountCount: number;
  hidden: boolean;
}

export function BalanceCard({
  balances,
  accountCount,
  hidden,
}: BalanceCardProps) {
  const { colors, spacing } = useAppTheme();
  return (
    <Card
      style={{ backgroundColor: colors.accent, borderColor: colors.accent }}
    >
      <Text variant="label" tone="onAccent">
        Total available balance
      </Text>
      <AmountText
        paise={balances.available}
        hidden={hidden}
        variant="display"
        tone="onAccent"
        style={{ marginTop: spacing.xs }}
      />
      <View style={[styles.footer, { marginTop: spacing.md }]}>
        <Text variant="caption" tone="onAccent">
          Across {accountCount} accounts
        </Text>
        {balances.creditCardDue > 0 ? (
          <Text variant="caption" tone="onAccent">
            Card due{' '}
            <AmountText
              paise={balances.creditCardDue}
              hidden={hidden}
              variant="caption"
              tone="onAccent"
            />
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', justifyContent: 'space-between' },
});
