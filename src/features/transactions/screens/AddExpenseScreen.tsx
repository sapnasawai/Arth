import { useEffect, useLayoutEffect, useState } from 'react';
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
import { matchCategory, type CategoryRule } from '../../../core/categoryRules';
import {
  earliestEntryDate,
  isSameCalendarDate,
  occurredAtForEntryDate,
  toIstDate,
  type CalendarDate,
} from '../../../core/dates';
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
import { looksLikeCardBillPayment } from '../../../core/transfers';
import { getAppDatabase } from '../../../data/db/appDatabase';
import type { CategoryRuleRepository } from '../../../data/repositories/categoryRuleRepository';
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
  DateField,
  SegmentedControl,
  Text,
  TextField,
  categoryIcon,
  categoryLabel,
  FormFooter,
  type SegmentOption,
  useAnnounce,
  useAppTheme,
} from '../../../ui';
import { categoryRuleRepository } from '../../categories/categoryRulesService';
import { AlwaysUseToggle } from '../../categories/components/AlwaysUseToggle';
import { useAlwaysUse } from '../../categories/hooks/useAlwaysUse';
import { useRefocusKey } from '../../categories/hooks/useRefocusKey';
import { NeedsAccountPrompt } from '../../onboarding/components/NeedsAccountPrompt';

const localRepository = createTransactionRepository(getAppDatabase);
const systemNow = () => new Date().toISOString();

export type EntryKind = 'expense' | 'income';

const KIND_OPTIONS: readonly SegmentOption<EntryKind>[] = [
  { value: 'expense', label: 'Spend' },
  { value: 'income', label: 'Income' },
];

interface AddExpenseViewProps {
  repository: TransactionRepository;
  onDone: () => void;
  getNow?: () => string;
  /** Edit this spend or income instead of adding a new one (adds Delete). */
  editing?: Expense | Income;
  /** Called when the user switches between Spend and Income (e.g. to retitle the screen). */
  onKindChange?: (kind: EntryKind) => void;
  /** Category rules (spends only): preselect from them and offer "Always use …". Omit to turn off. */
  rules?: Pick<CategoryRuleRepository, 'listRules' | 'upsertRule'>;
  /** Shows a "Manage category rules" link (editing a spend). */
  onManageRules?: () => void;
  /** Bump to re-read rules (e.g. back from "Manage category rules"). */
  rulesRefreshKey?: number;
  /** Shown when there are no accounts yet: every entry needs one. */
  onAddAccount?: () => void;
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
  rules,
  onManageRules,
  rulesRefreshKey = 0,
  onAddAccount,
}: AddExpenseViewProps) {
  const { colors, radii, spacing, typography } = useAppTheme();
  const [defaults, setDefaults] = useState<QuickAddDefaults | null>(null);
  const [kind, setKind] = useState<EntryKind>(editing?.kind ?? 'expense');
  const [amountText, setAmountText] = useState(
    editing ? formatPaiseForInput(editing.amount) : '',
  );
  const [chosenCategory, setChosenCategory] = useState<CategoryId>(
    editing?.kind === 'expense' ? editing.categoryId : 'food',
  );
  // Until the user taps a category, a matching rule may pick it (add only).
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [ruleList, setRuleList] = useState<CategoryRule[] | null>(null);
  const [accountId, setAccountId] = useState(editing?.accountId ?? '');
  const [note, setNote] = useState(
    editing?.kind === 'expense' ? noteFor(editing) : '',
  );
  const [source, setSource] = useState(
    editing?.kind === 'income' ? editing.source : '',
  );
  // The IST day it happened (T8). Defaults to today; editing shows the saved day.
  const [entryDate, setEntryDate] = useState<CalendarDate>(() =>
    toIstDate(editing?.occurredAt ?? getNow()),
  );
  // The chosen day left the allowed range while the form was open (e.g. past
  // midnight at a month end).
  const [dateUnavailable, setDateUnavailable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  // Accounts/defaults didn't load: a different problem from a failed save,
  // with its own message and a retry.
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const isIncome = kind === 'income';
  const nowIso = getNow();

  useEffect(() => {
    repository
      .getQuickAddDefaults()
      .then(loaded => {
        setLoadFailed(false);
        setDefaults(loaded);
        // When editing, keep the spend's own account and category.
        if (!editing) {
          setAccountId(loaded.accountId);
          if (loaded.categoryId) {
            setChosenCategory(loaded.categoryId);
          }
        }
      })
      .catch(() => setLoadFailed(true));
  }, [repository, editing, loadAttempt]);

  useEffect(() => {
    // Rules are a convenience: if they can't load, logging still works.
    rules
      ?.listRules()
      .then(setRuleList)
      .catch(() => setRuleList(null));
  }, [rules, rulesRefreshKey]);

  // Rules are for spends only: income has no category. Derived, not stored,
  // so clearing or changing the note undoes a rule's pick.
  const ruleCategory =
    !editing && !isIncome && !categoryTouched && ruleList
      ? matchCategory(note, ruleList)
      : null;
  const categoryId = ruleCategory ?? chosenCategory;
  const alwaysUse = useAlwaysUse(note, categoryId, isIncome ? null : ruleList);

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

  const amountError =
    amountText !== '' && amount === null
      ? 'Enter an amount up to ₹1 crore, with at most 2 decimals.'
      : null;
  const sourceError =
    sourceProblem && sourceProblem !== 'empty'
      ? SOURCE_PROBLEM_TEXT[sourceProblem]
      : null;
  const noIncomeAccountError =
    isIncome && defaults && accounts.length === 0
      ? 'Add a bank, cash or wallet account to log income.'
      : null;
  const loadErrorText = loadFailed
    ? "Couldn't load your accounts and categories."
    : null;
  const saveErrorText = failed ? "Couldn't save. Please try again." : null;
  // iOS has no live regions: speak each error/nudge as it appears.
  useAnnounce(amountError);
  useAnnounce(sourceError);
  useAnnounce(
    !sourceError && sourceHint === 'own_transfer'
      ? 'This looks like money moved between your own accounts, not income.'
      : null,
  );
  useAnnounce(noIncomeAccountError);
  useAnnounce(
    ruleCategory ? `${categoryLabel(ruleCategory)}, picked by your rule` : null,
  );
  useAnnounce(dateUnavailable ? 'That date is no longer available.' : null);
  useAnnounce(
    !isIncome && looksLikeCardBillPayment(note)
      ? "Paying a credit card bill? That isn't a new spend."
      : null,
  );
  useAnnounce(loadErrorText);
  useAnnounce(saveErrorText);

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

  /**
   * The instant to store. Editing without changing the day keeps the saved
   * instant, time and all; otherwise today is "now" and a past day is noon
   * IST (`occurredAtForEntryDate`). Throws if the day is no longer choosable.
   */
  function chosenOccurredAt(): string {
    if (
      editing &&
      isSameCalendarDate(entryDate, toIstDate(editing.occurredAt))
    ) {
      return editing.occurredAt;
    }
    return occurredAtForEntryDate(entryDate, getNow());
  }

  async function save() {
    if (amount === null) {
      return;
    }
    let occurredAt: string;
    try {
      occurredAt = chosenOccurredAt();
    } catch {
      setDateUnavailable(true);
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
            occurredAt,
          });
        } else {
          await repository.addIncome({
            ...details,
            occurredAt,
          });
        }
        onDone();
        return;
      }
      // Two separate writes (rule, then spend), not one transaction. The rule
      // goes first so a failed rule saves nothing. If the spend then fails,
      // the rule the user explicitly asked for stays saved; retrying Save
      // upserts it again harmlessly (same key, same category).
      if (alwaysUse.learn && rules) {
        await rules.upsertRule(note, categoryId);
      }
      const details = {
        amount,
        categoryId,
        accountId: selectedAccountId,
        // No note? Use the category name so the transaction list stays readable.
        merchant: note.trim() || categoryLabel(categoryId),
      };
      if (editing) {
        await repository.updateExpense(editing.id, {
          ...details,
          occurredAt,
        });
      } else {
        await repository.addExpense({
          ...details,
          occurredAt,
        });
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

  if (!defaults && !loadFailed) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} accessibilityLabel="Loading" />
      </View>
    );
  }

  // No account yet (onboarding skipped, or the last one deleted): explain why
  // rather than show a form whose Save can never be enabled.
  if (!editing && defaults && defaults.accounts.length === 0) {
    return (
      <NeedsAccountPrompt
        subject="Every spend and income"
        onAddAccount={onAddAccount}
        testID="add-needs-account"
        style={[
          styles.flex,
          { backgroundColor: colors.background, padding: spacing.lg },
        ]}
      />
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
          <SegmentedControl
            options={KIND_OPTIONS}
            value={isIncome ? 'income' : 'expense'}
            onChange={switchKind}
            accessibilityLabel="Type"
            testID="entry-kind"
          />
        )}

        {/* The amount is the hero: big, tabular, on its own surface. */}
        <View
          style={[
            styles.amountPanel,
            {
              backgroundColor: colors.surface,
              borderColor: colors.separator,
              borderRadius: radii.xl,
              paddingHorizontal: spacing.xl,
              paddingVertical: spacing.lg,
              gap: spacing.xs,
            },
          ]}
        >
          <Text variant="label" tone="textMuted">
            {isIncome ? 'Amount received' : 'Amount spent'}
          </Text>
          <View style={[styles.amountRow, { gap: spacing.sm }]}>
            {/* Decorative: the input's label already says "in rupees". */}
            <Text
              variant="title"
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
              // Quick-add opens straight into the amount; editing doesn't pop the keyboard.
              autoFocus={!editing}
              maxLength={14}
              accessibilityLabel="Amount in rupees"
              testID="amount-input"
              // The hero size is already large; cap growth so it still fits.
              maxFontSizeMultiplier={1.5}
              style={[typography.amount, styles.amount, { color: colors.text }]}
            />
          </View>
        </View>
        {amountError ? (
          <Text
            variant="caption"
            tone="negative"
            accessibilityLiveRegion="polite"
            testID="amount-error"
          >
            {amountError}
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
            {sourceError ? (
              <Text
                variant="caption"
                tone="negative"
                accessibilityLiveRegion="polite"
              >
                {sourceError}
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
                isn't income, and would count twice. Use Move money in Accounts
                instead.
              </Text>
            ) : null}
            {/* Transfers have their own screen (F1), and refunds have no
                editor (F5): both are easy to mis-log as income. */}
            <Text variant="caption" tone="textMuted" testID="income-hints">
              Moved your own money between accounts? That isn't income. Use Move
              money in Accounts instead.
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
          <View
            style={{ gap: spacing.sm }}
            accessibilityRole="radiogroup"
            accessibilityLabel="Category"
          >
            <Text variant="label" tone="textMuted">
              Category
            </Text>
            <View style={[styles.wrap, { gap: spacing.sm }]}>
              {CATEGORY_IDS.map(id => (
                <Chip
                  key={id}
                  label={categoryLabel(id)}
                  icon={categoryIcon(id)}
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
                Picked by your rule for “{note.trim()}”. Tap another to change
                it.
              </Text>
            ) : null}
          </View>
        )}

        {accounts.length > 1 ? (
          <View
            style={{ gap: spacing.sm }}
            accessibilityRole="radiogroup"
            accessibilityLabel={isIncome ? 'Received in' : 'Paid from'}
          >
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
        {noIncomeAccountError ? (
          <Text
            variant="caption"
            tone="negative"
            accessibilityLiveRegion="polite"
          >
            {noIncomeAccountError}
          </Text>
        ) : null}

        <DateField
          label={isIncome ? 'Received on' : 'Spent on'}
          value={entryDate}
          onChange={date => {
            setEntryDate(date);
            setDateUnavailable(false);
          }}
          today={toIstDate(nowIso)}
          minDate={earliestEntryDate(nowIso)}
          testID="entry-date"
        />
        {dateUnavailable ? (
          <Text
            variant="caption"
            tone="negative"
            accessibilityLiveRegion="polite"
            testID="date-unavailable"
          >
            That date is no longer available. Pick another.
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
        {!isIncome && looksLikeCardBillPayment(note) ? (
          // F1: the card's spends were counted when made; a nudge, not a block.
          <Text
            variant="caption"
            tone="warning"
            accessibilityLiveRegion="polite"
            testID="card-bill-warning"
          >
            Paying a credit card bill? That isn't a new spend: what you bought
            on the card already counts. Use Pay card bill (Move money in
            Accounts) instead.
          </Text>
        ) : null}

        {isIncome ? null : (
          <AlwaysUseToggle
            offer={alwaysUse.offer}
            categoryId={categoryId}
            value={alwaysUse.learn}
            onValueChange={alwaysUse.setLearn}
            disabled={saving}
          />
        )}

        {loadErrorText ? (
          <View style={{ gap: spacing.sm }} testID="load-error">
            <Text tone="negative" accessibilityLiveRegion="polite">
              {loadErrorText}
            </Text>
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => {
                setLoadFailed(false);
                setLoadAttempt(n => n + 1);
              }}
              testID="retry-load"
            />
          </View>
        ) : null}
        {saveErrorText ? (
          <Text tone="negative" accessibilityLiveRegion="polite">
            {saveErrorText}
          </Text>
        ) : null}

        {editing && !isIncome && onManageRules ? (
          <Pressable
            onPress={onManageRules}
            accessibilityRole="link"
            accessibilityLabel="Manage category rules"
            testID="manage-rules"
            style={styles.linkTarget}
          >
            <Text variant="label" tone="accent">
              Manage category rules
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {/* Pinned below the scroll area and above the keyboard, so the quickest
          path is: type the amount → tap Save. iOS's number pad has no Done key. */}
      <FormFooter>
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
          <Button
            label={isIncome ? 'Delete income' : 'Delete spend'}
            variant="danger"
            onPress={confirmDelete}
            disabled={saving}
            testID="delete-expense"
          />
        ) : null}
      </FormFooter>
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
      // Replace, not push: after saving the account, the user lands back
      // where they started and can tap "+ Add" again with a working form.
      onAddAccount={() => navigation.replace('EditAccount', {})}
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
  const rulesRefreshKey = useRefocusKey();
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
        <Text variant="heading" accessibilityRole="header">
          This transaction is no longer available
        </Text>
      </View>
    );
  }
  if (!entry) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} accessibilityLabel="Loading" />
      </View>
    );
  }
  return (
    <AddExpenseView
      repository={localRepository}
      editing={entry}
      onDone={() => navigation.goBack()}
      rules={categoryRuleRepository}
      rulesRefreshKey={rulesRefreshKey}
      onManageRules={() => navigation.navigate('CategoryRules')}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  amountPanel: { borderWidth: StyleSheet.hairlineWidth },
  amountRow: { flexDirection: 'row', alignItems: 'center' },
  amount: { flex: 1, padding: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  linkTarget: { minHeight: 44, justifyContent: 'center' },
});
