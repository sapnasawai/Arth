import { Pressable, StyleSheet, View } from 'react-native';
import type { BalanceSummary } from '../../../core/summaries';
import { AmountText, Card, Text, useAppTheme } from '../../../ui';

interface BalanceCardProps {
  balances: BalanceSummary;
  accountCount: number;
  hidden: boolean;
  onOpenAccounts?: () => void;
}

export function BalanceCard({
  balances,
  accountCount,
  hidden,
  onOpenAccounts,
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
        <Pressable
          onPress={onOpenAccounts}
          disabled={!onOpenAccounts}
          accessibilityRole="button"
          accessibilityLabel={
            accountCount === 0
              ? 'No accounts yet. Add an account'
              : `Across ${accountCount} accounts. Manage accounts`
          }
          hitSlop={8}
          testID="open-accounts"
        >
          <Text variant="caption" tone="onAccent">
            {accountCount === 0
              ? 'No accounts yet · Add one'
              : `Across ${accountCount} account${
                  accountCount === 1 ? '' : 's'
                }`}
            {onOpenAccounts ? ' ›' : ''}
          </Text>
        </Pressable>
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
