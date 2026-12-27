import { Pressable, StyleSheet } from 'react-native';
import { formatInr } from '../../../core/money';
import type { Paise } from '../../../core/types';
import { AmountText, Icon, Text, useAppTheme } from '../../../ui';

interface BillsHeldBackProps {
  /** Bills not yet marked paid this month (F2). */
  count: number;
  total: Paise;
  /** Of those, how many are past their due day. */
  overdue: number;
  hidden: boolean;
  onOpenBills?: () => void;
}

const bills = (n: number) => `${n} bill${n === 1 ? '' : 's'}`;

/**
 * Why today's pocket is smaller than budget ÷ days: unpaid bills are set
 * aside first. Quiet unless a bill is overdue, which is said in words too.
 */
export function BillsHeldBack({
  count,
  total,
  overdue,
  hidden,
  onOpenBills,
}: BillsHeldBackProps) {
  const { spacing } = useAppTheme();
  if (count === 0) {
    return null;
  }
  const overdueText = overdue > 0 ? `${bills(overdue)} past due date` : null;
  return (
    <Pressable
      onPress={onOpenBills}
      disabled={!onOpenBills}
      accessibilityRole={onOpenBills ? 'button' : undefined}
      accessibilityLabel={`${
        hidden ? 'Amount hidden' : formatInr(total)
      } held back for ${bills(count)} not marked paid${
        overdueText ? `. ${overdueText}` : ''
      }${onOpenBills ? '. Open bills' : ''}`}
      testID="bills-held-back"
      style={[styles.row, { gap: spacing.md, paddingHorizontal: spacing.xs }]}
    >
      <Icon
        name="receipt"
        size={20}
        tone={overdue > 0 ? 'warning' : 'textMuted'}
      />
      <Text variant="label" tone="textMuted" style={styles.grow}>
        <AmountText
          paise={total}
          hidden={hidden}
          variant="label"
          tone="textMuted"
        />{' '}
        held back for {bills(count)} not marked paid
        {overdueText ? (
          <Text variant="label" tone="warning">
            {` · ${overdueText}`}
          </Text>
        ) : null}
      </Text>
      {onOpenBills ? (
        <Icon name="chevron-right" size={16} tone="textMuted" />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  grow: { flex: 1 },
});
