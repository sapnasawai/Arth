import { StyleSheet, View } from 'react-native';
import { formatShortDate } from '../../../core/dates';
import { formatInr } from '../../../core/money';
import type { Transaction } from '../../../core/types';
import {
  AmountText,
  INCOME_ICON,
  ListRow,
  Text,
  categoryIcon,
  categoryLabel,
  type IconName,
} from '../../../ui';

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

interface TransactionRowProps {
  transaction: Transaction;
  hidden?: boolean;
  /** Off inside day-grouped lists, where the section header already shows the date. */
  showDate?: boolean;
  /** Makes the row a button (e.g. open the editor). */
  onPress?: () => void;
}

/** One transaction: category icon tile, name, category (and date), signed amount. */
export function TransactionRow({
  transaction: tx,
  hidden = false,
  showDate = true,
  onPress,
}: TransactionRowProps) {
  const { title, kindLabel, icon, inflow } = describe(tx);
  const date = formatShortDate(tx.occurredAt);
  // A spend saved without a note is named after its category; don't repeat it.
  const parts = [
    kindLabel === title ? null : kindLabel,
    showDate ? date : null,
  ].filter((p): p is string => p !== null);
  const spoken = hidden
    ? 'amount hidden'
    : `${inflow ? 'received' : 'spent'} ${formatInr(tx.amount)}`;

  return (
    <ListRow
      onPress={onPress}
      title={title}
      subtitle={parts.join(' · ') || undefined}
      accessibilityLabel={[title, ...parts, spoken].join(', ')}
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
