import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import {
  formatInr,
  formatPaiseForInput,
  parseRupeesInput,
} from '../../../core/money';
import type { CategoryId, Paise } from '../../../core/types';
import type { BudgetRepository } from '../../../data/repositories/budgetRepository';
import type { RootStackScreenProps } from '../../../navigation/types';
import {
  Button,
  Text,
  categoryLabel,
  useAppTheme,
  useKeyboardHeight,
} from '../../../ui';
import { budgetRepository } from './BudgetsScreen';

interface EditBudgetViewProps {
  repository: Pick<
    BudgetRepository,
    'getBudgetData' | 'setMonthlyBudget' | 'setCategoryLimit'
  >;
  /** Absent: the overall monthly budget. */
  categoryId?: CategoryId;
  onDone: () => void;
}

/** Set, change or remove the monthly budget or one category's limit. */
export function EditBudgetView({
  repository,
  categoryId,
  onDone,
}: EditBudgetViewProps) {
  const { colors, spacing, typography } = useAppTheme();
  const keyboardHeight = useKeyboardHeight();
  const [current, setCurrent] = useState<Paise | null | undefined>(undefined);
  const [amountText, setAmountText] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    repository
      .getBudgetData()
      .then(data => {
        const existing = categoryId
          ? data.categoryLimits[categoryId] ?? null
          : data.monthlyBudget;
        setCurrent(existing);
        setAmountText(existing === null ? '' : formatPaiseForInput(existing));
      })
      .catch(() => {
        setCurrent(null);
        setFailed(true);
      });
  }, [repository, categoryId]);

  const amount = parseRupeesInput(amountText);
  const subject = categoryId
    ? `${categoryLabel(categoryId)} limit`
    : 'Monthly budget';

  async function save(value: Paise | null) {
    setSaving(true);
    setFailed(false);
    try {
      if (categoryId) {
        await repository.setCategoryLimit(categoryId, value);
      } else {
        await repository.setMonthlyBudget(value);
      }
      onDone();
    } catch {
      setFailed(true);
      setSaving(false);
    }
  }

  if (current === undefined) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <View style={[styles.flex, { padding: spacing.lg, gap: spacing.md }]}>
        <Text variant="heading" accessibilityRole="header">
          {subject}
        </Text>
        <Text tone="textMuted">
          {categoryId
            ? 'A monthly limit for this category. Arth shows how much is left and warns you near it.'
            : 'How much you want to spend in a month, bills included. Safe to spend today is based on this.'}
        </Text>
        <View style={styles.amountRow}>
          <Text variant="display" tone="textMuted">
            ₹
          </Text>
          <TextInput
            value={amountText}
            onChangeText={setAmountText}
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            keyboardType="decimal-pad"
            autoFocus
            maxLength={14}
            accessibilityLabel={`${subject} in rupees`}
            testID="budget-amount-input"
            style={[typography.display, styles.amount, { color: colors.text }]}
          />
        </View>
        {amountText !== '' && amount === null ? (
          <Text variant="caption" tone="negative">
            Enter an amount up to ₹1 crore, with at most 2 decimals.
          </Text>
        ) : null}
        {failed ? (
          <Text tone="negative" accessibilityLiveRegion="polite">
            Couldn't save. Please try again.
          </Text>
        ) : null}
      </View>
      <View
        style={{
          padding: spacing.lg,
          gap: spacing.sm,
          marginBottom: keyboardHeight,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.border,
        }}
      >
        <Button
          label={
            amount === null
              ? 'Save'
              : `Save ${formatInr(amount, { showPaise: amount % 100 !== 0 })}`
          }
          onPress={() => save(amount)}
          disabled={amount === null || saving}
          testID="save-budget"
        />
        {current !== null ? (
          <Button
            label={categoryId ? 'Remove limit' : 'Remove budget'}
            variant="danger"
            onPress={() => save(null)}
            disabled={saving}
            testID="remove-budget"
          />
        ) : null}
      </View>
    </View>
  );
}

export function EditBudgetScreen({
  navigation,
  route,
}: RootStackScreenProps<'EditBudget'>) {
  return (
    <EditBudgetView
      repository={budgetRepository}
      categoryId={route.params.categoryId}
      onDone={() => navigation.goBack()}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  amount: { flex: 1, padding: 0 },
});
