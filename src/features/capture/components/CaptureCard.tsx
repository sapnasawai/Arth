import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatIstTime, formatShortDate } from '../../../core/dates';
import { formatInr } from '../../../core/money';
import {
  CATEGORY_IDS,
  type Account,
  type CategoryId,
} from '../../../core/types';
import type { PendingCapture } from '../../../data/repositories/captureRepository';
import {
  Button,
  Card,
  Chip,
  Text,
  categoryColor,
  categoryLabel,
  useAppTheme,
} from '../../../ui';

interface CaptureCardProps {
  capture: PendingCapture;
  accounts: Account[];
  defaultCategory: CategoryId;
  defaultAccountId: string;
  busy: boolean;
  onConfirm: (categoryId: CategoryId, accountId: string) => void;
  onDismiss: () => void;
}

const DUPLICATE_HINT: Record<'transaction' | 'capture', string> = {
  transaction: 'You may have already logged this spend yourself.',
  capture:
    'Another payment of the same amount came in moments apart. Check it is not the same one.',
};

/** One captured payment: pick a category (and account), then add it or dismiss it. */
export function CaptureCard({
  capture,
  accounts,
  defaultCategory,
  defaultAccountId,
  busy,
  onConfirm,
  onDismiss,
}: CaptureCardProps) {
  const { spacing } = useAppTheme();
  const [categoryId, setCategoryId] = useState(defaultCategory);
  const [accountId, setAccountId] = useState(defaultAccountId);
  const amountLabel = formatInr(capture.amount, {
    showPaise: capture.amount % 100 !== 0,
  });
  const payee = capture.payee ?? 'Unknown payee';
  const when = `${formatShortDate(capture.postedAt)}, ${formatIstTime(
    capture.postedAt,
  )}`;

  return (
    <Card style={{ gap: spacing.md }} testID={`capture-${capture.id}`}>
      <View
        accessible
        accessibilityLabel={`${amountLabel} to ${payee}, via ${capture.sourceApp}, ${when}`}
      >
        {/* Exact amount, paise included: the user is checking it against the payment. */}
        <Text variant="title" tabular>
          {amountLabel}
        </Text>
        <Text numberOfLines={1}>{payee}</Text>
        <Text variant="caption" tone="textMuted">
          via {capture.sourceApp} · {when}
        </Text>
      </View>

      {capture.possibleDuplicate ? (
        <Text
          variant="caption"
          tone="negative"
          accessibilityLiveRegion="polite"
        >
          {DUPLICATE_HINT[capture.possibleDuplicate.kind]}
        </Text>
      ) : null}

      <View accessibilityRole="radiogroup" accessibilityLabel="Category">
        <View style={[styles.wrap, { gap: spacing.sm }]}>
          {CATEGORY_IDS.map(id => (
            <Chip
              key={id}
              label={categoryLabel(id)}
              dotColor={categoryColor(id)}
              selected={id === categoryId}
              onPress={() => setCategoryId(id)}
            />
          ))}
        </View>
      </View>

      {accounts.length > 1 ? (
        <View accessibilityRole="radiogroup" accessibilityLabel="Paid from">
          <View style={[styles.wrap, { gap: spacing.sm }]}>
            {accounts.map(account => (
              <Chip
                key={account.id}
                label={account.name}
                selected={account.id === accountId}
                onPress={() => setAccountId(account.id)}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View style={[styles.actions, { gap: spacing.sm }]}>
        <View style={styles.action}>
          <Button
            label="Not a spend"
            variant="secondary"
            onPress={onDismiss}
            disabled={busy}
            accessibilityLabel={`Not a spend: ${amountLabel} to ${payee}`}
            testID={`dismiss-${capture.id}`}
          />
        </View>
        <View style={styles.action}>
          <Button
            label={`Add ${amountLabel}`}
            onPress={() => onConfirm(categoryId, accountId)}
            disabled={busy || accountId === ''}
            accessibilityLabel={`Add ${amountLabel} to ${payee} as ${categoryLabel(
              categoryId,
            )}`}
            testID={`confirm-${capture.id}`}
          />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  actions: { flexDirection: 'row' },
  action: { flex: 1 },
});
