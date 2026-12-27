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
  /** With no accounts, the card becomes a prompt that opens this. */
  onAddAccount?: () => void;
}

export function BalanceCard({
  balances,
  accountCount,
  hidden,
  onOpenAccounts,
  onPayCardBill,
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
      {/* One line, shrunk to fit at large font sizes or for big balances; the
          full amount stays in the accessibility label. */}
      <AmountText
        paise={balances.available}
        hidden={hidden}
        variant="display"
        tone="onAccent"
        style={{ marginTop: spacing.xs }}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
        testID="balance-amount"
      />
      {/* F4: this is a typed-in starting balance adjusted by logged entries,
          not a figure from the bank, so say so (FINANCIAL_DOMAIN §6). */}
      <Text
        variant="caption"
        tone="onAccent"
        style={{ marginTop: spacing.xs }}
        testID="balance-basis"
      >
        Estimated from your starting balances and what you've logged
      </Text>
      <View style={[styles.footer, { marginTop: spacing.md, gap: spacing.md }]}>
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
          style={styles.footerItem}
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
            // Says what the tap does, and nothing extra when inert.
            accessibilityLabel={`Card due ${
              hidden ? 'amount hidden' : `${formatInr(balances.creditCardDue)}`
            }${onPayCardBill ? '. Pay card bill' : ''}`}
            hitSlop={8}
            testID="pay-card-bill"
            style={styles.footerItem}
          >
            <Text variant="caption" tone="onAccent" style={styles.cardDue}>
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
          <Text
            variant="caption"
            tone="onAccent"
            style={[styles.footerItem, styles.cardDue]}
            testID="card-credit"
          >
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
  // Both footer items may shrink and wrap instead of overflowing the card.
  footerItem: { flexShrink: 1 },
  cardDue: { textAlign: 'right' },
});
