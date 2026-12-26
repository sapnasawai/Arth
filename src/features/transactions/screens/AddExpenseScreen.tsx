import { useEffect, useLayoutEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {
  MAX_SOURCE_LENGTH,
  incomeSourceHint,
  incomeSourceProblem,
  type SourceProblem,
} from '../../../core/income';
import {
  formatInr,
  formatPaiseForInput,
  parseRupeesInput,
} from '../../../core/money';
import {
  CATEGORY_IDS,
  type Account,
  type CategoryId,
} from '../../../core/types';
import { getAppDatabase } from '../../../data/db/appDatabase';
import {
  createTransactionRepository,
  type Expense,
  type Income,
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

export type EntryKind = 'expense' | 'income';

interface AddExpenseViewProps {
  repository: TransactionRepository;
  onDone: () => void;
  getNow?: () => string;
  /** Edit this spend or income instead of adding a new one (adds Delete). */
  editing?: Expense | Income;
  /** Called when the user switches between Spend and Income (e.g. to retitle the screen). */
  onKindChange?: (kind: EntryKind) => void;
}

/** One-tap fills for the most common kinds of income; any text is allowed. */
const COMMON_SOURCES = ['Salary', 'Freelance', 'Business', 'Interest', 'Gift'];

const SOURCE_PROBLEM_TEXT: Record<Exclude<SourceProblem, 'empty'>, string> = {
  too_long: `Keep it to ${MAX_SOURCE_LENGTH} characters.`,
  account_number: 'Use a name, not an account or card number.',
};

/** A card's balance is an amount owed, so income can only land elsewhere. */
const canReceiveIncome = (account: Account) => account.kind !== 'credit_card';

/** A spend saved without a note was named after its category; show an empty note. */
function noteFor(expense: Expense): string {
  return expense.merchant === categoryLabel(expense.categoryId)
    ? ''
    : expense.merchant;
}

/**
 * Log a spend in a few taps: amount → category → (optional) note → Save.
 * Switching to Income asks for a source instead of a category and note.
 * With `editing`, the same form updates or deletes an existing entry; its
 * kind can't change (delete it and add the other kind instead).
 */
export function AddExpenseView({
  repository,
  onDone,
  getNow = systemNow,
  editing,
  onKindChange,
}: AddExpenseViewProps) {
  const { colors, spacing, typography } = useAppTheme();
  const keyboardHeight = useKeyboardHeight();
  const [defaults, setDefaults] = useState<QuickAddDefaults | null>(null);
  const [kind, setKind] = useState<EntryKind>(editing?.kind ?? 'expense');
  const [amountText, setAmountText] = useState(
    editing ? formatPaiseForInput(editing.amount) : '',
  );
  const [categoryId, setCategoryId] = useState<CategoryId>(
    editing?.kind === 'expense' ? editing.categoryId : 'food',
  );
  const [accountId, setAccountId] = useState(editing?.accountId ?? '');
  const [note, setNote] = useState(
    editing?.kind === 'expense' ? noteFor(editing) : '',
  );
  const [source, setSource] = useState(
    editing?.kind === 'income' ? editing.source : '',
  );
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const isIncome = kind === 'income';

  useEffect(() => {
    repository
      .getQuickAddDefaults()
      .then(loaded => {
        setDefaults(loaded);
        // When editing, keep the spend's own account and category.
        if (!editing) {
          setAccountId(loaded.accountId);
          if (loaded.categoryId) {
            setCategoryId(loaded.categoryId);
          }
        }
      })
      .catch(() => setFailed(true));
  }, [repository, editing]);

  const accounts = (defaults?.accounts ?? []).filter(
    a => !isIncome || canReceiveIncome(a),
  );
  // The chosen account, or — when it isn't valid for this kind (e.g. the
  // last-used card when logging income, or nothing chosen yet) — the first
  // valid one, so Save is never disabled by a picker that may be hidden.
  // If the account list failed to load, trust the chosen one; the repository
  // still rejects unknown accounts and cards for income.
  const selectedAccountId = !defaults
    ? accountId
    : accounts.some(a => a.id === accountId)
    ? accountId
    : accounts[0]?.id ?? '';
  const accountValid = selectedAccountId !== '';
  const amount = parseRupeesInput(amountText);
  const sourceProblem = isIncome ? incomeSourceProblem(source) : null;
  const sourceHint = isIncome ? incomeSourceHint(source) : null;
  const canSave =
    amount !== null && accountValid && sourceProblem === null && !saving;

  function switchKind(next: EntryKind) {
    if (next === kind) {
      return;
    }
    setKind(next);
    onKindChange?.(next);
    // Income can't go into a card: pin the valid account shown, so switching
    // back to Spend keeps it rather than jumping back to the card.
    if (next === 'income' && defaults) {
      const income = defaults.accounts.filter(canReceiveIncome);
      if (!income.some(a => a.id === accountId)) {
        setAccountId(income[0]?.id ?? '');
      }
    }
  }

  async function save() {
    if (amount === null) {
      return;
    }
    setSaving(true);
    setFailed(false);
    try {
      if (isIncome) {
        const details = {
          amount,
          accountId: selectedAccountId,
          source: source.trim(),
        };
        if (editing) {
          await repository.updateIncome(editing.id, {
            ...details,
            occurredAt: editing.occurredAt,
          });
        } else {
          await repository.addIncome({ ...details, occurredAt: getNow() });
        }
        onDone();
        return;
      }
      const details = {
        amount,
        categoryId,
        accountId: selectedAccountId,
        // No note? Use the category name so the transaction list stays readable.
        merchant: note.trim() || categoryLabel(categoryId),
      };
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
    const noun = editing.kind === 'income' ? 'income' : 'spend';
    Alert.alert(
      `Delete this ${noun}?`,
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
              if (editing.kind === 'income') {
                await repository.deleteIncome(editing.id);
              } else {
                await repository.deleteExpense(editing.id);
              }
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
        {editing ? null : (
          <View
            style={[styles.wrap, { gap: spacing.sm }]}
            accessibilityRole="radiogroup"
            accessibilityLabel="Type"
          >
            <Chip
              label="Spend"
              selected={!isIncome}
              onPress={() => switchKind('expense')}
            />
            <Chip
              label="Income"
              selected={isIncome}
              onPress={() => switchKind('income')}
            />
          </View>
        )}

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

        {isIncome ? (
          <View style={{ gap: spacing.sm }}>
            <TextField
              value={source}
              onChangeText={setSource}
              placeholder="Where did it come from?"
              maxLength={MAX_SOURCE_LENGTH}
              returnKeyType="done"
              accessibilityLabel="Income source"
              testID="source-input"
            />
            {sourceProblem && sourceProblem !== 'empty' ? (
              <Text variant="caption" tone="negative">
                {SOURCE_PROBLEM_TEXT[sourceProblem]}
              </Text>
            ) : sourceHint === 'own_transfer' ? (
              // A nudge, not a block: the words can have innocent meanings.
              <Text
                variant="caption"
                tone="warning"
                accessibilityLiveRegion="polite"
                testID="source-transfer-warning"
              >
                This looks like money moved between your own accounts. That
                isn't income, and would count twice. Correct the balances in
                Accounts instead.
              </Text>
            ) : null}
            {/* No transfer kind yet (F1), and refunds have no editor (F5):
                both are easy to mis-log as income, which double counts. */}
            <Text variant="caption" tone="textMuted" testID="income-hints">
              Moved your own money between accounts? That isn't income. Correct
              the balances in Accounts instead.
              {'\n'}
              Got money back for a purchase? Edit or delete that spend instead.
            </Text>
            <View
              style={[styles.wrap, { gap: spacing.sm }]}
              accessibilityRole="radiogroup"
              accessibilityLabel="Common sources"
            >
              {COMMON_SOURCES.map(label => (
                <Chip
                  key={label}
                  label={label}
                  selected={source.trim() === label}
                  onPress={() => {
                    setSource(label);
                    Keyboard.dismiss();
                  }}
                />
              ))}
            </View>
          </View>
        ) : (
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
        )}

        {accounts.length > 1 ? (
          <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
            <Text variant="label" tone="textMuted">
              {isIncome ? 'Received in' : 'Paid from'}
            </Text>
            <View style={[styles.wrap, { gap: spacing.sm }]}>
              {accounts.map(account => (
                <Chip
                  key={account.id}
                  label={account.name}
                  selected={account.id === selectedAccountId}
                  onPress={() => setAccountId(account.id)}
                />
              ))}
            </View>
          </View>
        ) : null}
        {isIncome && defaults && accounts.length === 0 ? (
          <Text variant="caption" tone="negative">
            Add a bank, cash or wallet account to log income.
          </Text>
        ) : null}

        {isIncome ? null : (
          <TextField
            value={note}
            onChangeText={setNote}
            placeholder="What was it for? (optional)"
            maxLength={60}
            returnKeyType="done"
            accessibilityLabel="What was it for"
            testID="note-input"
          />
        )}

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
              label={isIncome ? 'Delete income' : 'Delete spend'}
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
      onDone={() => navigation.goBack()}
      // The navigator's static title says "Add spend"; follow the toggle.
      onKindChange={kind =>
        navigation.setOptions({
          title: kind === 'income' ? 'Add income' : 'Add spend',
        })
      }
    />
  );
}

export function EditExpenseScreen({
  navigation,
  route,
}: RootStackScreenProps<'EditExpense'>) {
  const { colors, spacing } = useAppTheme();
  const [entry, setEntry] = useState<Expense | Income | null>(null);
  const [missing, setMissing] = useState(false);
  const { transactionId } = route.params;

  useEffect(() => {
    localRepository
      .getEditable(transactionId)
      .then(setEntry)
      .catch(() => setMissing(true));
  }, [transactionId]);

  // One route edits both kinds; the navigator's static title says "Edit spend".
  const isIncome = entry?.kind === 'income';
  useLayoutEffect(() => {
    if (isIncome) {
      navigation.setOptions({ title: 'Edit income' });
    }
  }, [isIncome, navigation]);

  if (missing) {
    return (
      <View
        style={[
          styles.center,
          { backgroundColor: colors.background, padding: spacing.lg },
        ]}
      >
        <Text variant="heading">This transaction is no longer available</Text>
      </View>
    );
  }
  if (!entry) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  return (
    <AddExpenseView
      repository={localRepository}
      editing={entry}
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
