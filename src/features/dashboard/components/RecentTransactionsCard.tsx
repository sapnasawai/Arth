import { Pressable, StyleSheet, View } from 'react-native';
import { dayKeyOf, formatIstTime, formatShortDate } from '../../../core/dates';
import { formatInr } from '../../../core/money';
import type { Transaction } from '../../../core/types';
import {
  AmountText,
  Card,
  Icon,
  SectionHeader,
  Text,
  categoryLabel,
  useAppTheme,
} from '../../../ui';
import { CATEGORY_ICONS, INCOME_ICON } from './categoryIcon';

interface RecentTransactionsCardProps {
  transactions: Transaction[];
  hidden: boolean;
  onSeeAll: () => void;
  /** Makes spends and income open the editor, as in the Transactions list. */
  onEditTransaction?: (transactionId: string) => void;
  /** Today's entries show a time instead of a date. */
  now: string;
}

/** Home's last few spends and income, as one grouped list. Transfers never appear (§3b). */
export function RecentTransactionsCard({
  transactions,
  hidden,
  onSeeAll,
  onEditTransaction,
  now,
}: RecentTransactionsCardProps) {
  const { spacing } = useAppTheme();
  const today = dayKeyOf(now);
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ paddingHorizontal: spacing.xs }}>
        <SectionHeader
          title="Recent transactions"
          actionLabel="See all"
          onAction={onSeeAll}
          actionAccessibilityLabel="See all transactions"
        />
      </View>
      <Card
        style={{ paddingVertical: spacing.xs, paddingHorizontal: spacing.lg }}
      >
        {transactions.length === 0 ? (
          <Text
            tone="textMuted"
            style={{ paddingVertical: spacing.md }}
            testID="recent-empty"
          >
            No transactions yet. Tap + below to log your first spend.
          </Text>
        ) : (
          // Five rows inside a ScrollView: a plain map, not a virtualised
          // list (nesting one inside a ScrollView breaks virtualisation).
          transactions.map((tx, index) => (
            <RecentRow
              key={tx.id}
              transaction={tx}
              hidden={hidden}
              today={dayKeyOf(tx.occurredAt) === today}
              first={index === 0}
              // Refunds have no editor yet (F5), so they stay plain rows.
              onPress={
                tx.kind !== 'refund' && onEditTransaction
                  ? () => onEditTransaction(tx.id)
                  : undefined
              }
            />
          ))
        )}
      </Card>
    </View>
  );
}

function describe(tx: Transaction) {
  if (tx.kind === 'income') {
    return {
      title: tx.source,
      kindLabel: 'Income',
      icon: INCOME_ICON,
      inflow: true,
    };
  }
  return {
    title: tx.merchant,
    kindLabel: tx.kind === 'refund' ? 'Refund' : categoryLabel(tx.categoryId),
    icon: CATEGORY_ICONS[tx.categoryId],
    inflow: tx.kind === 'refund',
  };
}

function RecentRow({
  transaction: tx,
  hidden,
  today,
  first,
  onPress,
}: {
  transaction: Transaction;
  hidden: boolean;
  today: boolean;
  first: boolean;
  onPress?: () => void;
}) {
  const { colors, radii, spacing } = useAppTheme();
  const { title, kindLabel, icon, inflow } = describe(tx);
  const when = today
    ? formatIstTime(tx.occurredAt)
    : formatShortDate(tx.occurredAt);
  // A spend saved without a note is named after its category; don't repeat it.
  const subtitle = [kindLabel === title ? null : kindLabel, when]
    .filter((p): p is string => p !== null)
    .join(' · ');
  const spoken = hidden
    ? 'amount hidden'
    : `${inflow ? 'received' : 'spent'} ${formatInr(tx.amount)}`;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={[title, subtitle, spoken].join(', ')}
      style={({ pressed }) => [
        styles.row,
        {
          gap: spacing.md,
          paddingVertical: spacing.md,
          borderTopColor: colors.separator,
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.tile,
          { backgroundColor: colors.accentMuted, borderRadius: radii.sm },
        ]}
      >
        <Icon name={icon} size={20} tone="accent" />
      </View>
      <View style={styles.text}>
        <Text variant="body" style={styles.strong} numberOfLines={2}>
          {title}
        </Text>
        <Text variant="label" tone="textMuted">
          {subtitle}
        </Text>
      </View>
      {inflow && !hidden ? (
        // "+" as well as the colour, so money in doesn't rely on colour alone.
        <Text variant="body" tone="positive" tabular style={styles.strong}>
          +
          <AmountText
            paise={tx.amount}
            tone="positive"
            variant="body"
            style={styles.strong}
          />
        </Text>
      ) : (
        <AmountText
          paise={inflow ? tx.amount : -tx.amount}
          hidden={hidden}
          tone={inflow ? 'positive' : 'text'}
          variant="body"
          style={styles.strong}
        />
      )}
    </Pressable>
  );
}

const TILE = 40;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  tile: {
    width: TILE,
    height: TILE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  strong: { fontWeight: '600' },
});
