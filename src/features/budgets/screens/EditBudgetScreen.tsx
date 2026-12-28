import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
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
  FormFooter,
  Text,
  categoryLabel,
  useAnnounce,
  useAppTheme,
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
  const [current, setCurrent] = useState<Paise | null | undefined>(undefined);
  const [amountText, setAmountText] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  // Without the current value we can't safely offer Save or Remove (it could
  // silently overwrite a limit we never showed), so a load failure gets its
  // own state with a retry.
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    repository
      .getBudgetData()
      .then(data => {
        setLoadFailed(false);
        const existing = categoryId
          ? data.categoryLimits[categoryId] ?? null
          : data.monthlyBudget;
        setCurrent(existing);
        setAmountText(existing === null ? '' : formatPaiseForInput(existing));
      })
      .catch(() => setLoadFailed(true));
  }, [repository, categoryId, loadAttempt]);

  const amount = parseRupeesInput(amountText);
  const subject = categoryId
    ? `${categoryLabel(categoryId)} limit`
    : 'Monthly budget';
  const amountError =
    amountText !== '' && amount === null
      ? 'Enter an amount up to ₹1 crore, with at most 2 decimals.'
      : null;
  const saveError = failed ? "Couldn't save. Please try again." : null;
  const loadError = loadFailed
    ? categoryId
      ? "Couldn't load this limit."
      : "Couldn't load your budget."
    : null;
  // iOS has no live regions; Android reads accessibilityLiveRegion.
  useAnnounce(amountError);
  useAnnounce(saveError);
  useAnnounce(loadError);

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

  function confirmRemove() {
    const noun = categoryId ? 'limit' : 'budget';
    Alert.alert(
      categoryId ? `Remove the ${subject}?` : 'Remove your monthly budget?',
      categoryId
        ? 'This category will have no limit until you set one again.'
        : 'Safe to spend today needs a monthly budget. You can set one again any time.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Remove ${noun}`,
          style: 'destructive',
          onPress: () => {
            save(null);
          },
        },
      ],
    );
  }

  if (loadError) {
    return (
      <View
        style={[
          styles.center,
          {
            backgroundColor: colors.background,
            padding: spacing.lg,
            gap: spacing.md,
          },
        ]}
        testID="budget-load-error"
      >
        <Text tone="negative" accessibilityLiveRegion="polite">
          {loadError}
        </Text>
        <Button
          label="Try again"
          variant="secondary"
          onPress={() => {
            setLoadFailed(false);
            setLoadAttempt(n => n + 1);
          }}
          testID="retry-load-budget"
        />
      </View>
    );
  }

  if (current === undefined) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} accessibilityLabel="Loading" />
      </View>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.flex}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      >
        <Text variant="heading" accessibilityRole="header">
          {subject}
        </Text>
        <Text tone="textMuted">
          {categoryId
            ? 'A monthly limit for this category. Arth shows how much is left and warns you near it.'
            : 'How much you want to spend in a month, bills included. Safe to spend today is based on this.'}
        </Text>
        <View style={[styles.amountRow, { gap: spacing.sm }]}>
          {/* Decorative: the input's label already says "in rupees". */}
          <Text
            variant="display"
            tone="textMuted"
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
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
            maxFontSizeMultiplier={1.5}
            style={[typography.display, styles.amount, { color: colors.text }]}
          />
        </View>
        {amountError ? (
          <Text
            variant="caption"
            tone="negative"
            accessibilityLiveRegion="polite"
          >
            {amountError}
          </Text>
        ) : null}
        {saveError ? (
          <Text tone="negative" accessibilityLiveRegion="polite">
            {saveError}
          </Text>
        ) : null}
      </ScrollView>
      <FormFooter>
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
            onPress={confirmRemove}
            disabled={saving}
            testID="remove-budget"
          />
        ) : null}
      </FormFooter>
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
  amountRow: { flexDirection: 'row', alignItems: 'center' },
  amount: { flex: 1, padding: 0 },
});
