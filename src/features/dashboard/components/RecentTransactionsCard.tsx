import { StyleSheet, View } from 'react-native';
import { dayKeyOf, formatIstTime, formatShortDate } from '../../../core/dates';
import { formatInr } from '../../../core/money';
import type { Transaction } from '../../../core/types';
import {
  AmountText,
  INCOME_ICON,
  ListRow,
  ListSection,
  ListSectionItem,
  SectionHeader,
  Text,
  categoryIcon,
  categoryLabel,
  useAppTheme,
  type IconName,
} from '../../../ui';

interface RecentTransactionsCardProps {
  transactions: Transaction[];
  hidden: boolean;
  onSeeAll: () => void;
  /** Makes spends and income open the editor, as in the Transactions list. */
  onEditTransaction?: (transactionId: string) => void;
  /** Today's entries show a time instead of a date. */
  now: string;
}

/**
 * Home's last few spends and income, as one grouped list. Rows look like the
 * Transactions list's, but today's entries show a time. Transfers never
 * appear (§3b).
 */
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
      {/* Five rows inside a ScrollView: a plain list, not a virtualised one
          (nesting one inside a ScrollView breaks virtualisation). */}
      <ListSection testID="recent-list">
        {transactions.length === 0 ? (
          <ListSectionItem>
            <Text tone="textMuted" testID="recent-empty">
              No transactions yet. Tap + below to log your first spend.
            </Text>
          </ListSectionItem>
        ) : (
          transactions.map(tx => (
            <RecentRow
              key={tx.id}
              transaction={tx}
              hidden={hidden}
              today={dayKeyOf(tx.occurredAt) === today}
              // Refunds have no editor yet (F5), so they stay plain rows.
              onPress={
                tx.kind !== 'refund' && onEditTransaction
                  ? () => onEditTransaction(tx.id)
                  : undefined
              }
            />
          ))
        )}
      </ListSection>
    </View>
  );
}

function describe(tx: Transaction): {
  title: string;
  kindLabel: string;
  icon: IconName;
  inflow: boolean;
} {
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
    icon: categoryIcon(tx.categoryId),
    inflow: tx.kind === 'refund',
  };
}

function RecentRow({
  transaction: tx,
  hidden,
  today,
  onPress,
}: {
  transaction: Transaction;
  hidden: boolean;
  today: boolean;
  onPress?: () => void;
}) {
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
    <ListRow
      onPress={onPress}
      title={title}
      subtitle={subtitle}
      accessibilityLabel={[title, subtitle, spoken].join(', ')}
      icon={icon}
      trailing={
        inflow && !hidden ? (
          // "+" as well as the colour, so money in doesn't rely on colour alone.
          <View style={styles.signed}>
            <Text tabular tone="positive">
              +
            </Text>
            <AmountText paise={tx.amount} tone="positive" />
          </View>
        ) : (
          <AmountText
            paise={inflow ? tx.amount : -tx.amount}
            hidden={hidden}
            tone={inflow ? 'positive' : 'text'}
          />
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  signed: { flexDirection: 'row' },
});
