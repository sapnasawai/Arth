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
          accessibilityLabel={`Across ${accountCount} accounts. Manage accounts`}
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
          <Text
            variant="caption"
            tone="onAccent"
            style={[styles.footerItem, styles.cardDue]}
          >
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
  // Both footer items may shrink and wrap instead of overflowing the card.
  footerItem: { flexShrink: 1 },
  cardDue: { textAlign: 'right' },
});
