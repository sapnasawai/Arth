import { formatShortDate } from '../../../core/dates';
import { formatInr } from '../../../core/money';
import type { TransferListItem } from '../../../core/transfers';
import { AmountText, ListRow } from '../../../ui';

interface TransferRowProps {
  transfer: TransferListItem;
  hidden?: boolean;
  /** Off inside day-grouped lists, where the section header already shows the date. */
  showDate?: boolean;
  onPress?: () => void;
}

/**
 * A transfer in a list: neutral on purpose. No + or −, no category colour,
 * because the money stayed with the user (F1).
 */
export function TransferRow({
  transfer: t,
  hidden = false,
  showDate = true,
  onPress,
}: TransferRowProps) {
  const title = `${t.fromName} → ${t.toName}`;
  const parts = [
    'Transfer',
    t.note,
    showDate ? formatShortDate(t.occurredAt) : null,
  ].filter((p): p is string => !!p);
  const spoken = hidden ? 'amount hidden' : `moved ${formatInr(t.amount)}`;
  return (
    <ListRow
      onPress={onPress}
      title={title}
      subtitle={parts.join(' · ')}
      accessibilityLabel={[
        `${t.fromName} to ${t.toName}`,
        ...parts,
        spoken,
      ].join(', ')}
      testID={`transfer-row-${t.id}`}
      // Neutral on purpose: not money in or out.
      icon="transfer"
      iconTone="neutral"
      trailing={
        <AmountText paise={t.amount} hidden={hidden} tone="textMuted" />
      }
    />
  );
}
