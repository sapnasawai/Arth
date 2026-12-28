import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  TextInput,
} from 'react-native';
import { formatPaiseForInput, parseRupeesInput } from '../../../core/money';
import {
  ACCOUNT_KINDS,
  type AccountKind,
  type Paise,
} from '../../../core/types';
import {
  validateAccountName,
  type AccountRepository,
  type AccountWithUsage,
} from '../../../data/repositories/accountRepository';
import type { RootStackScreenProps } from '../../../navigation/types';
import {
  Button,
  Chip,
  FormFooter,
  Text,
  TextField,
  useAnnounce,
  useAppTheme,
} from '../../../ui';
import { BALANCE_LABEL, KIND_ICON, KIND_LABEL } from '../accountKinds';
import { accountRepository } from '../accountsService';

interface EditAccountViewProps {
  repository: AccountRepository;
  /** Absent: a new account. */
  accountId?: string;
  onDone: () => void;
}

/**
 * An empty or zero balance is ₹0; otherwise the usual rupee rules apply. A
 * card may start with "-": a credit after overpaying, kept when the card is
 * only renamed.
 */
function parseBalance(text: string, kind: AccountKind): Paise | null {
  const trimmed = text.trim();
  if (trimmed === '' || /^-?0+(\.0{1,2})?$/.test(trimmed)) {
    return 0;
  }
  if (kind === 'credit_card' && trimmed.startsWith('-')) {
    const credit = parseRupeesInput(trimmed.slice(1));
    return credit === null ? null : -credit;
  }
  return parseRupeesInput(trimmed);
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/** "4 spends", "1 transfer" or "4 spends and 1 transfer". */
function usageText(account: AccountWithUsage): string {
  return [
    account.transactionCount > 0
      ? plural(account.transactionCount, 'spend')
      : null,
    account.transferCount > 0
      ? plural(account.transferCount, 'transfer')
      : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' and ');
}

function nameProblem(name: string): string | null {
  if (name.trim() === '') {
    return null; // not an error yet, just incomplete
  }
  try {
    validateAccountName(name);
    return null;
  } catch (error) {
    return error instanceof RangeError ? error.message : 'Check the name';
  }
}

/** Add an account, or rename one and correct its balance. */
export function EditAccountView({
  repository,
  accountId,
  onDone,
}: EditAccountViewProps) {
  const { colors, spacing } = useAppTheme();
  const [existing, setExisting] = useState<AccountWithUsage | null | undefined>(
    accountId ? undefined : null,
  );
  const [name, setName] = useState('');
  const balanceRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [kind, setKind] = useState<AccountKind>('bank');
  const [balanceText, setBalanceText] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!accountId) {
      return;
    }
    repository
      .listAccounts()
      .then(list => {
        const account = list.find(a => a.id === accountId) ?? null;
        setExisting(account);
        if (account) {
          setName(account.name);
          setKind(account.kind);
          setBalanceText(
            account.balance === 0 ? '' : formatPaiseForInput(account.balance),
          );
        }
      })
      .catch(() => {
        setExisting(null);
        setFailed(true);
      });
  }, [repository, accountId]);

  const balance = parseBalance(balanceText, kind);
  const problem = nameProblem(name);
  const canSave =
    name.trim() !== '' && problem === null && balance !== null && !saving;
  const balanceError =
    balance === null
      ? 'Enter an amount up to ₹1 crore, with at most 2 decimals.'
      : null;
  const saveError = failed ? "Couldn't save. Please try again." : null;
  useAnnounce(problem);
  useAnnounce(balanceError);
  useAnnounce(saveError);

  async function run(action: () => Promise<unknown>) {
    setSaving(true);
    setFailed(false);
    try {
      await action();
      onDone();
    } catch {
      setFailed(true);
      setSaving(false);
    }
  }

  function save() {
    if (balance === null) {
      return;
    }
    run(() =>
      existing
        ? repository.updateAccount(existing.id, { name, balance })
        : repository.addAccount({ name, kind, balance }),
    );
  }

  function confirmDelete() {
    if (!existing) {
      return;
    }
    Alert.alert(`Delete ${existing.name}?`, "This can't be undone.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => run(() => repository.deleteAccount(existing.id)),
      },
    ]);
  }

  if (existing === undefined) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} accessibilityLabel="Loading" />
      </View>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      >
        {existing ? null : (
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Account type"
            style={{ gap: spacing.sm }}
          >
            <Text variant="label" tone="textMuted">
              Type
            </Text>
            <View style={[styles.wrap, { gap: spacing.sm }]}>
              {ACCOUNT_KINDS.map(k => (
                <Chip
                  key={k}
                  label={KIND_LABEL[k]}
                  icon={KIND_ICON[k]}
                  selected={k === kind}
                  onPress={() => setKind(k)}
                />
              ))}
            </View>
          </View>
        )}
        <View style={{ gap: spacing.xs }}>
          <Text variant="label" tone="textMuted">
            Nickname
          </Text>
          <TextField
            value={name}
            onChangeText={setName}
            placeholder="e.g. Salary account"
            maxLength={40}
            accessibilityLabel="Account nickname"
            testID="account-name"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => balanceRef.current?.focus()}
          />
          <Text
            variant="caption"
            tone={problem ? 'negative' : 'textMuted'}
            accessibilityLiveRegion="polite"
            // Screen readers read "••0000" as "bullet bullet"; say it plainly.
            accessibilityLabel={
              problem ??
              "Don't enter account or card numbers. The last four digits, for example 0000, are fine."
            }
          >
            {problem ??
              "Don't enter account or card numbers. The last 4 digits, like ••0000, are fine."}
          </Text>
        </View>
        <View style={{ gap: spacing.xs }}>
          <Text variant="label" tone="textMuted">
            {BALANCE_LABEL[kind]} (₹)
          </Text>
          <TextField
            value={balanceText}
            onChangeText={setBalanceText}
            placeholder="0"
            // iOS's decimal pad has no minus key, so a card credit ("-500")
            // couldn't be typed; Android's decimal pad has one.
            keyboardType={
              kind === 'credit_card'
                ? Platform.select({
                    ios: 'numbers-and-punctuation',
                    default: 'decimal-pad',
                  })
                : 'decimal-pad'
            }
            maxLength={14}
            accessibilityLabel={`${BALANCE_LABEL[kind]} in rupees`}
            testID="account-balance"
            ref={balanceRef}
          />
        </View>
        {balance === null ? (
          <Text
            variant="caption"
            tone="negative"
            accessibilityLiveRegion="polite"
          >
            {balanceError}
          </Text>
        ) : kind === 'credit_card' && balance < 0 ? (
          <Text variant="caption" tone="textMuted" testID="card-credit-hint">
            A minus amount is a credit on the card (you paid more than you
            owed).
          </Text>
        ) : existing ? (
          <Text variant="caption" tone="textMuted">
            Changing the balance corrects it directly. It isn't recorded as a
            spend.
          </Text>
        ) : null}
        {failed ? (
          <Text tone="negative" accessibilityLiveRegion="polite">
            {saveError}
          </Text>
        ) : null}
      </ScrollView>
      <FormFooter>
        <Button
          label={existing ? 'Save changes' : 'Add account'}
          onPress={save}
          disabled={!canSave}
          testID="save-account"
        />
        {existing ? (
          existing.transactionCount > 0 || existing.transferCount > 0 ? (
            <Text variant="caption" tone="textMuted" testID="delete-blocked">
              This account has {usageText(existing)}, so it can't be deleted.
            </Text>
          ) : (
            <Button
              label="Delete account"
              variant="danger"
              onPress={confirmDelete}
              disabled={saving}
              testID="delete-account"
            />
          )
        ) : null}
      </FormFooter>
    </View>
  );
}

export function EditAccountScreen({
  navigation,
  route,
}: RootStackScreenProps<'EditAccount'>) {
  return (
    <EditAccountView
      repository={accountRepository}
      accountId={route.params.accountId}
      onDone={() => navigation.goBack()}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
