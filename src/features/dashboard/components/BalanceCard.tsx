import { Pressable, StyleSheet, View } from 'react-native';
import { formatInr } from '../../../core/money';
import type { BalanceSummary } from '../../../core/summaries';
import { AmountText, Card, Text, useAppTheme } from '../../../ui';

interface BalanceCardProps {
  balances: BalanceSummary;
  accountCount: number;
  hidden: boolean;
  onOpenAccounts?: () => void;
  /** "Pay card bill": record paying the card from a bank account (a transfer). */
  onPayCardBill?: () => void;
}

export function BalanceCard({
  balances,
  accountCount,
  hidden,
  onOpenAccounts,
  onPayCardBill,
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
          accessibilityLabel={`Across ${accountCount} accounts. Manage accounts`}
          hitSlop={8}
          testID="open-accounts"
        >
          <Text variant="caption" tone="onAccent">
            Across {accountCount} account{accountCount === 1 ? '' : 's'}
            {onOpenAccounts ? ' ›' : ''}
          </Text>
        </Pressable>
        {balances.creditCardDue > 0 ? (
          <Pressable
            onPress={onPayCardBill}
            disabled={!onPayCardBill}
            accessibilityRole="button"
            accessibilityLabel={`Card due ${
              hidden ? 'amount hidden' : `${formatInr(balances.creditCardDue)}`
            }${onPayCardBill ? '. Pay card bill' : ''}`}
            hitSlop={8}
            testID="pay-card-bill"
          >
            <Text variant="caption" tone="onAccent">
              Card due{' '}
              <AmountText
                paise={balances.creditCardDue}
                hidden={hidden}
                variant="caption"
                tone="onAccent"
              />
              {onPayCardBill ? ' · Pay ›' : ''}
            </Text>
          </Pressable>
        ) : balances.creditCardCredit > 0 ? (
          // Only when nothing is owed: a credit never offsets another card's due.
          <Text variant="caption" tone="onAccent" testID="card-credit">
            Card credit{' '}
            <AmountText
              paise={balances.creditCardCredit}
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
