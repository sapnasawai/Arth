import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatIstTime, formatShortDate } from '../../../core/dates';
import { matchCategory, type CategoryRule } from '../../../core/categoryRules';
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
import { AlwaysUseToggle } from '../../categories/components/AlwaysUseToggle';
import { useAlwaysUse } from '../../categories/hooks/useAlwaysUse';

interface CaptureCardProps {
  capture: PendingCapture;
  accounts: Account[];
  defaultCategory: CategoryId;
  defaultAccountId: string;
  /** The user's category rules; a rule for the payee beats the default. Null: none loaded. */
  rules?: readonly CategoryRule[] | null;
  busy: boolean;
  /** `learn`: the user asked to always use this category for the payee. */
  onConfirm: (
    categoryId: CategoryId,
    accountId: string,
    learn: boolean,
  ) => void;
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
  rules = null,
  busy,
  onConfirm,
  onDismiss,
}: CaptureCardProps) {
  const { spacing } = useAppTheme();
  const ruleCategory =
    capture.payee && rules ? matchCategory(capture.payee, rules) : null;
  // The starting pick is fixed when the card appears, so it never changes
  // under the user's finger; the caption below follows the current rules.
  const [categoryId, setCategoryId] = useState(ruleCategory ?? defaultCategory);
  const alwaysUse = useAlwaysUse(capture.payee ?? '', categoryId, rules);
  const [chosenAccountId, setAccountId] = useState(defaultAccountId);
  // Falls back to the default when the chosen account isn't in the list, e.g.
  // the card appeared before the first account existed and the list reloaded.
  const accountId = accounts.some(a => a.id === chosenAccountId)
    ? chosenAccountId
    : defaultAccountId;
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
        {ruleCategory !== null && categoryId === ruleCategory ? (
          <Text
            variant="caption"
            tone="textMuted"
            style={{ marginTop: spacing.xs }}
            testID={`rule-applied-${capture.id}`}
          >
            Matches your rule for this payee.
          </Text>
        ) : null}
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

      <AlwaysUseToggle
        offer={alwaysUse.offer}
        categoryId={categoryId}
        value={alwaysUse.learn}
        onValueChange={alwaysUse.setLearn}
        disabled={busy}
        testID={`always-use-${capture.id}`}
      />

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
            onPress={() => onConfirm(categoryId, accountId, alwaysUse.learn)}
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
