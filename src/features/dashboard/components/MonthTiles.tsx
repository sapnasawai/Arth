import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { formatInr } from '../../../core/money';
import type { BalanceSummary } from '../../../core/summaries';
import type { Paise } from '../../../core/types';
import { AmountText, Icon, Text, useAppTheme } from '../../../ui';

interface MonthTilesProps {
  spentThisMonth: Paise;
  /** 0 when not set: the spent tile then shows no "of budget" line. */
  monthlyBudget: Paise;
  balances: BalanceSummary;
  accountCount: number;
  hidden: boolean;
  onOpenAccounts?: () => void;
  /** "Pay card bill": record paying the card from a bank account (a transfer). */
  onPayCardBill?: () => void;
  /** With no accounts, the balance tile becomes a prompt that opens this. */
  onAddAccount?: () => void;
}

// At large text sizes two half-width tiles would squeeze amounts to a
// sliver, so they stack instead.
const STACK_FONT_SCALE = 1.3;

const FIT_ONE_LINE = {
  numberOfLines: 1,
  adjustsFontSizeToFit: true,
  minimumFontScale: 0.5,
} as const;

const accounts = (count: number) => `${count} account${count === 1 ? '' : 's'}`;

/** "Spent this month" and "Balance" side by side, plus the card due when a card is owed. */
export function MonthTiles({
  spentThisMonth,
  monthlyBudget,
  balances,
  accountCount,
  hidden,
  onOpenAccounts,
  onPayCardBill,
  onAddAccount,
}: MonthTilesProps) {
  const { colors, radii, spacing } = useAppTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_FONT_SCALE;
  const addAccount = onAddAccount ?? onOpenAccounts;

  const amount = (paise: Paise) =>
    hidden ? 'amount hidden' : formatInr(paise);
  // Nested AmountText labels are ignored inside a parent Text or an
  // accessible tile, so each parent says its own sentence (never the mask).
  const spentLabel = `Spent this month, ${
    spentThisMonth < 0
      ? `${amount(-spentThisMonth)} refunded`
      : amount(spentThisMonth)
  }${monthlyBudget > 0 ? `, of ${amount(monthlyBudget)} budget` : ''}`;

  const balanceTile =
    accountCount === 0 ? (
      // A new user: "₹0" here would look like a real balance. Ask instead.
      <Tile
        onPress={addAccount}
        accessibilityLabel={
          addAccount ? 'No accounts yet. Add an account' : 'No accounts yet'
        }
        testID="balance-add-account"
        stacked={stacked}
      >
        <Text variant="label" tone="textMuted">
          Balance
        </Text>
        <Text variant="heading">Add your first account</Text>
        <Text variant="caption" tone="accent">
          Bank, cash, wallet or card{addAccount ? ' ›' : ''}
        </Text>
      </Tile>
    ) : (
      <Tile
        onPress={onOpenAccounts}
        // F4: say it's an estimate to screen readers as well as on screen.
        accessibilityLabel={`Balance, estimated, ${amount(
          balances.available,
        )} across ${accounts(accountCount)}${
          onOpenAccounts ? '. Manage accounts' : ''
        }`}
        testID="open-accounts"
        stacked={stacked}
      >
        <Text variant="label" tone="textMuted">
          Balance{onOpenAccounts ? ' ›' : ''}
        </Text>
        <AmountText
          paise={balances.available}
          hidden={hidden}
          variant="title"
          {...FIT_ONE_LINE}
          testID="balance-amount"
        />
        {/* F4: a typed-in starting balance adjusted by logged entries, not a
            figure from the bank (FINANCIAL_DOMAIN §6). */}
        <Text variant="caption" tone="textMuted" testID="balance-basis">
          Estimated from what you've logged
        </Text>
      </Tile>
    );

  return (
    <View style={{ gap: spacing.md }}>
      <View
        style={[stacked ? styles.column : styles.row, { gap: spacing.md }]}
        testID="month-tiles"
      >
        <Tile
          stacked={stacked}
          accessibilityLabel={spentLabel}
          testID="spent-tile"
        >
          <Text variant="label" tone="textMuted">
            Spent this month
          </Text>
          {spentThisMonth < 0 ? (
            // Refunds outweigh spending: say so, rather than "−₹500 spent".
            <Text
              variant="title"
              {...FIT_ONE_LINE}
              accessibilityLabel={`${amount(-spentThisMonth)} refunded`}
              testID="spent-refunded"
            >
              <AmountText
                paise={-spentThisMonth}
                hidden={hidden}
                variant="title"
              />{' '}
              refunded
            </Text>
          ) : (
            <AmountText
              paise={spentThisMonth}
              hidden={hidden}
              variant="title"
              {...FIT_ONE_LINE}
              testID="spent-amount"
            />
          )}
          {monthlyBudget > 0 ? (
            <Text
              variant="caption"
              tone="textMuted"
              accessibilityLabel={`of ${amount(monthlyBudget)} budget`}
            >
              of{' '}
              <AmountText
                paise={monthlyBudget}
                hidden={hidden}
                variant="caption"
                tone="textMuted"
              />{' '}
              budget
            </Text>
          ) : null}
        </Tile>
        {balanceTile}
      </View>
      {balances.creditCardDue > 0 ? (
        <Pressable
          onPress={onPayCardBill}
          disabled={!onPayCardBill}
          accessibilityRole="button"
          // Says what the tap does, and nothing extra when inert.
          accessibilityLabel={`Card due ${amount(balances.creditCardDue)}${
            onPayCardBill ? '. Pay card bill' : ''
          }`}
          testID="pay-card-bill"
          style={({ pressed }) => [
            styles.dueRow,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radii.md,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.sm,
              gap: spacing.md,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <Icon name="credit-card" size={20} tone="textMuted" />
          <Text
            variant="body"
            style={styles.grow}
            accessibilityLabel={`Card due ${amount(balances.creditCardDue)}`}
          >
            Card due{' '}
            <AmountText
              paise={balances.creditCardDue}
              hidden={hidden}
              variant="body"
              style={styles.strong}
            />
          </Text>
          {onPayCardBill ? (
            <Text variant="label" tone="accent">
              Pay ›
            </Text>
          ) : null}
        </Pressable>
      ) : balances.creditCardCredit > 0 ? (
        // Only when nothing is owed: a credit never offsets another card's due.
        <Text
          variant="caption"
          tone="textMuted"
          accessibilityLabel={`Card credit ${amount(
            balances.creditCardCredit,
          )}`}
          testID="card-credit"
        >
          Card credit{' '}
          <AmountText
            paise={balances.creditCardCredit}
            hidden={hidden}
            variant="caption"
            tone="textMuted"
          />
        </Text>
      ) : null}
    </View>
  );
}

function Tile({
  children,
  onPress,
  accessibilityLabel,
  testID,
  stacked,
}: {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
  stacked: boolean;
}) {
  const { colors, radii, spacing } = useAppTheme();
  const surface = {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  };
  const layout = stacked ? undefined : styles.half;
  if (!onPress) {
    return (
      <View
        style={[styles.tile, surface, layout]}
        // One stop for screen readers: label, amount and caption together.
        accessible
        accessibilityLabel={accessibilityLabel}
        testID={testID}
      >
        {children}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={({ pressed }) => [
        styles.tile,
        surface,
        layout,
        { opacity: pressed ? 0.85 : 1 },
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  column: { flexDirection: 'column' },
  half: { flex: 1 },
  tile: { borderWidth: StyleSheet.hairlineWidth },
  dueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    borderWidth: StyleSheet.hairlineWidth,
  },
  grow: { flex: 1 },
  strong: { fontWeight: '600' },
});
