import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Pressable,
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
import { matchCategory, type CategoryRule } from '../../../core/categoryRules';
import { CATEGORY_IDS, type CategoryId } from '../../../core/types';
import { getAppDatabase } from '../../../data/db/appDatabase';
import type { CategoryRuleRepository } from '../../../data/repositories/categoryRuleRepository';
import {
  createTransactionRepository,
  type Expense,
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
import { categoryRuleRepository } from '../../categories/categoryRulesService';
import { AlwaysUseToggle } from '../../categories/components/AlwaysUseToggle';
import { useAlwaysUse } from '../../categories/hooks/useAlwaysUse';
import { useRefocusKey } from '../../categories/hooks/useRefocusKey';

const localRepository = createTransactionRepository(getAppDatabase);
const systemNow = () => new Date().toISOString();

interface AddExpenseViewProps {
  repository: TransactionRepository;
  onDone: () => void;
  getNow?: () => string;
  /** Edit this spend instead of adding a new one (adds Delete). */
  editing?: Expense;
  /** Category rules: preselect from them and offer "Always use …". Omit to turn off. */
  rules?: Pick<CategoryRuleRepository, 'listRules' | 'upsertRule'>;
  /** Shows a "Manage category rules" link (edit mode). */
  onManageRules?: () => void;
  /** Bump to re-read rules (e.g. back from "Manage category rules"). */
  rulesRefreshKey?: number;
}

/** A spend saved without a note was named after its category; show an empty note. */
function noteFor(expense: Expense): string {
  return expense.merchant === categoryLabel(expense.categoryId)
    ? ''
    : expense.merchant;
}

/**
 * Log a spend in a few taps: amount → category → (optional) note → Save.
 * With `editing`, the same form updates or deletes an existing spend.
 */
export function AddExpenseView({
  repository,
  onDone,
  getNow = systemNow,
  editing,
  rules,
  onManageRules,
  rulesRefreshKey = 0,
}: AddExpenseViewProps) {
  const { colors, spacing, typography } = useAppTheme();
  const keyboardHeight = useKeyboardHeight();
  const [defaults, setDefaults] = useState<QuickAddDefaults | null>(null);
  const [amountText, setAmountText] = useState(
    editing ? formatPaiseForInput(editing.amount) : '',
  );
  const [chosenCategory, setChosenCategory] = useState<CategoryId>(
    editing?.categoryId ?? 'food',
  );
  // Until the user taps a category, a matching rule may pick it (add only).
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [ruleList, setRuleList] = useState<CategoryRule[] | null>(null);
  const [accountId, setAccountId] = useState(editing?.accountId ?? '');
  const [note, setNote] = useState(editing ? noteFor(editing) : '');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    repository
      .getQuickAddDefaults()
      .then(loaded => {
        setDefaults(loaded);
        // When editing, keep the spend's own account and category.
        if (!editing) {
          setAccountId(loaded.accountId);
          if (loaded.categoryId) {
            setChosenCategory(loaded.categoryId);
          }
        }
      })
      .catch(() => setFailed(true));
  }, [repository, editing]);

  useEffect(() => {
    // Rules are a convenience: if they can't load, logging still works.
    rules
      ?.listRules()
      .then(setRuleList)
      .catch(() => setRuleList(null));
  }, [rules, rulesRefreshKey]);

  // Derived, not stored: clearing or changing the note undoes a rule's pick.
  const ruleCategory =
    !editing && !categoryTouched && ruleList
      ? matchCategory(note, ruleList)
      : null;
  const categoryId = ruleCategory ?? chosenCategory;
  const alwaysUse = useAlwaysUse(note, categoryId, ruleList);

  const amount = parseRupeesInput(amountText);
  const canSave = amount !== null && accountId !== '' && !saving;

  async function save() {
    if (amount === null) {
      return;
    }
    setSaving(true);
    setFailed(false);
    try {
      const details = {
        amount,
        categoryId,
        accountId,
        // No note? Use the category name so the transaction list stays readable.
        merchant: note.trim() || categoryLabel(categoryId),
      };
      // Two separate writes (rule, then spend), not one transaction. The rule
      // goes first so a failed rule saves nothing. If the spend then fails,
      // the rule the user explicitly asked for stays saved; retrying Save
      // upserts it again harmlessly (same key, same category).
      if (alwaysUse.learn && rules) {
        await rules.upsertRule(note, categoryId);
      }
      if (editing) {
        // Editing keeps when it happened; only quick-add stamps "now".
        await repository.updateExpense(editing.id, {
          ...details,
          occurredAt: editing.occurredAt,
        });
      } else {
        await repository.addExpense({ ...details, occurredAt: getNow() });
      }
      onDone();
    } catch {
      // Not logged: the error could include the amount or note.
      setFailed(true);
      setSaving(false);
    }
  }

  function confirmDelete() {
    if (!editing) {
      return;
    }
    const account = defaults?.accounts.find(a => a.id === editing.accountId);
    Alert.alert(
      'Delete this spend?',
      `${formatInr(editing.amount, {
        showPaise: editing.amount % 100 !== 0,
      })} will be removed${
        account ? ` and the balance of ${account.name} updated` : ''
      }. This can't be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setSaving(true);
            setFailed(false);
            try {
              await repository.deleteExpense(editing.id);
              onDone();
            } catch {
              setFailed(true);
              setSaving(false);
            }
          },
        },
      ],
    );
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
            // Quick-add opens straight into the amount; editing doesn't pop the keyboard.
            autoFocus={!editing}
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
                  setChosenCategory(id);
                  setCategoryTouched(true);
                  // Amount is usually typed by now; reveal the rest of the form.
                  Keyboard.dismiss();
                }}
              />
            ))}
          </View>
          {ruleCategory ? (
            <Text
              variant="caption"
              tone="textMuted"
              accessibilityLiveRegion="polite"
              testID="rule-applied"
            >
              Picked by your rule for “{note.trim()}”. Tap another to change it.
            </Text>
          ) : null}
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

        <AlwaysUseToggle
          offer={alwaysUse.offer}
          categoryId={categoryId}
          value={alwaysUse.learn}
          onValueChange={alwaysUse.setLearn}
          disabled={saving}
        />

        {failed ? (
          <Text tone="negative" accessibilityLiveRegion="polite">
            Couldn't save. Please try again.
          </Text>
        ) : null}

        {editing && onManageRules ? (
          <Pressable
            onPress={onManageRules}
            accessibilityRole="link"
            accessibilityLabel="Manage category rules"
            hitSlop={8}
            testID="manage-rules"
          >
            <Text variant="label" tone="accent">
              Manage category rules
            </Text>
          </Pressable>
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
            editing
              ? 'Save changes'
              : amount === null
              ? 'Save'
              : `Save ${formatInr(amount, { showPaise: amount % 100 !== 0 })}`
          }
          onPress={save}
          disabled={!canSave}
          testID="save-expense"
        />
        {editing ? (
          <View style={{ marginTop: spacing.sm }}>
            <Button
              label="Delete spend"
              variant="danger"
              onPress={confirmDelete}
              disabled={saving}
              testID="delete-expense"
            />
          </View>
        ) : null}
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
      rules={categoryRuleRepository}
      onDone={() => navigation.goBack()}
    />
  );
}

export function EditExpenseScreen({
  navigation,
  route,
}: RootStackScreenProps<'EditExpense'>) {
  const { colors, spacing } = useAppTheme();
  const [expense, setExpense] = useState<Expense | null>(null);
  const [missing, setMissing] = useState(false);
  const rulesRefreshKey = useRefocusKey();
  const { transactionId } = route.params;

  useEffect(() => {
    localRepository
      .getExpense(transactionId)
      .then(setExpense)
      .catch(() => setMissing(true));
  }, [transactionId]);

  if (missing) {
    return (
      <View
        style={[
          styles.center,
          { backgroundColor: colors.background, padding: spacing.lg },
        ]}
      >
        <Text variant="heading">This spend is no longer available</Text>
      </View>
    );
  }
  if (!expense) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  return (
    <AddExpenseView
      repository={localRepository}
      rules={categoryRuleRepository}
      editing={expense}
      onDone={() => navigation.goBack()}
      onManageRules={() => navigation.navigate('CategoryRules')}
      rulesRefreshKey={rulesRefreshKey}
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
