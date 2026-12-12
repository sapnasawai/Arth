import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { formatInr, parseRupeesInput } from '../../../core/money';
import { CATEGORY_IDS, type CategoryId } from '../../../core/types';
import { getAppDatabase } from '../../../data/db/appDatabase';
import {
  createTransactionRepository,
  type QuickAddDefaults,
  type TransactionRepository,
} from '../../../data/repositories/transactionRepository';
import type { RootStackScreenProps } from '../../../navigation/types';
import {
  Button,
  Chip,
  Text,
  TextField,
  categoryColor,
  categoryLabel,
  useAppTheme,
  useKeyboardHeight,
} from '../../../ui';

const localRepository = createTransactionRepository(getAppDatabase);
const systemNow = () => new Date().toISOString();

interface AddExpenseViewProps {
  repository: TransactionRepository;
  onDone: () => void;
  getNow?: () => string;
}

/** Log a spend in a few taps: amount → category → (optional) note → Save. */
export function AddExpenseView({
  repository,
  onDone,
  getNow = systemNow,
}: AddExpenseViewProps) {
  const { colors, spacing, typography } = useAppTheme();
  const keyboardHeight = useKeyboardHeight();
  const [defaults, setDefaults] = useState<QuickAddDefaults | null>(null);
  const [amountText, setAmountText] = useState('');
  const [categoryId, setCategoryId] = useState<CategoryId>('food');
  const [accountId, setAccountId] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    repository
      .getQuickAddDefaults()
      .then(loaded => {
        setDefaults(loaded);
        setAccountId(loaded.accountId);
        if (loaded.categoryId) {
          setCategoryId(loaded.categoryId);
        }
      })
      .catch(() => setFailed(true));
  }, [repository]);

  const amount = parseRupeesInput(amountText);
  const canSave = amount !== null && accountId !== '' && !saving;

  async function save() {
    if (amount === null) {
      return;
    }
    setSaving(true);
    setFailed(false);
    try {
      await repository.addExpense({
        amount,
        categoryId,
        accountId,
        // No note? Use the category name so the transaction list stays readable.
        merchant: note.trim() || categoryLabel(categoryId),
        occurredAt: getNow(),
      });
      onDone();
    } catch {
      // Not logged: the error could include the amount or note.
      setFailed(true);
      setSaving(false);
    }
  }

  if (!defaults && !failed) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
      >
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
            accessibilityLabel="Amount in rupees"
            testID="amount-input"
            style={[typography.display, styles.amount, { color: colors.text }]}
          />
        </View>
        {amountText !== '' && amount === null ? (
          <Text variant="caption" tone="negative">
            Enter an amount up to ₹1 crore, with at most 2 decimals.
          </Text>
        ) : null}

        <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
          <Text variant="label" tone="textMuted">
            Category
          </Text>
          <View style={[styles.wrap, { gap: spacing.sm }]}>
            {CATEGORY_IDS.map(id => (
              <Chip
                key={id}
                label={categoryLabel(id)}
                dotColor={categoryColor(id)}
                selected={id === categoryId}
                onPress={() => {
                  setCategoryId(id);
                  // Amount is usually typed by now; reveal the rest of the form.
                  Keyboard.dismiss();
                }}
              />
            ))}
          </View>
        </View>

        {defaults && defaults.accounts.length > 1 ? (
          <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
            <Text variant="label" tone="textMuted">
              Paid from
            </Text>
            <View style={[styles.wrap, { gap: spacing.sm }]}>
              {defaults.accounts.map(account => (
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

        <TextField
          value={note}
          onChangeText={setNote}
          placeholder="What was it for? (optional)"
          maxLength={60}
          returnKeyType="done"
          accessibilityLabel="What was it for"
          testID="note-input"
        />

        {failed ? (
          <Text tone="negative" accessibilityLiveRegion="polite">
            Couldn't save. Please try again.
          </Text>
        ) : null}
      </ScrollView>
      {/* Pinned below the scroll area and above the keyboard, so the quickest
          path is: type the amount → tap Save. iOS's number pad has no Done key. */}
      <View
        style={{
          padding: spacing.lg,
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
          onPress={save}
          disabled={!canSave}
          testID="save-expense"
        />
      </View>
    </View>
  );
}

export function AddExpenseScreen({
  navigation,
}: RootStackScreenProps<'AddExpense'>) {
  return (
    <AddExpenseView
      repository={localRepository}
      onDone={() => navigation.goBack()}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  amount: { flex: 1, padding: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
