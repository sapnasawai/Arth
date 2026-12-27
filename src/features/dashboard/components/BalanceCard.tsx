import { Pressable, StyleSheet, View } from 'react-native';
import type { BalanceSummary } from '../../../core/summaries';
import { AmountText, Card, Text, useAppTheme } from '../../../ui';

interface BalanceCardProps {
  balances: BalanceSummary;
  accountCount: number;
  hidden: boolean;
  onOpenAccounts?: () => void;
  /** With no accounts, the card becomes a prompt that opens this. */
  onAddAccount?: () => void;
}

export function BalanceCard({
  balances,
  accountCount,
  hidden,
  onOpenAccounts,
  onAddAccount,
}: BalanceCardProps) {
  const { colors, spacing } = useAppTheme();
  if (accountCount === 0) {
    // A new user: "₹0" here would look like a real balance. Ask instead.
    const onPress = onAddAccount ?? onOpenAccounts;
    return (
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole="button"
        accessibilityLabel="No accounts yet. Add an account"
        testID="balance-add-account"
      >
        <Card
          style={{
            backgroundColor: colors.accent,
            borderColor: colors.accent,
            gap: spacing.xs,
          }}
        >
          <Text variant="label" tone="onAccent">
            Total available balance
          </Text>
          <Text variant="title" tone="onAccent">
            Add your first account
          </Text>
          <Text variant="caption" tone="onAccent">
            Bank, cash, wallet or card{onPress ? ' ›' : ''}
          </Text>
        </Card>
      </Pressable>
    );
  }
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
          // Says what the tap does (opens Accounts), and nothing when inert.
          accessibilityLabel={`Across ${accountCount} account${
            accountCount === 1 ? '' : 's'
          }${onOpenAccounts ? '. Manage accounts' : ''}`}
          hitSlop={8}
          testID="open-accounts"
        >
          <Text variant="caption" tone="onAccent">
            Across {accountCount} account{accountCount === 1 ? '' : 's'}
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
