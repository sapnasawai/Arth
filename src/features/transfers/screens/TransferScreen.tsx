import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
  formatInr,
  formatPaiseForInput,
  parseRupeesInput,
} from '../../../core/money';
import {
  MAX_TRANSFER_NOTE_LENGTH,
  cardToPay,
  transferNoteProblem,
  transferProblemText,
  transferWarnings,
  type Transfer,
  type TransferWarning,
} from '../../../core/transfers';
import type { Account } from '../../../core/types';
import type { TransferRepository } from '../../../data/repositories/transferRepository';
import type { RootStackScreenProps } from '../../../navigation/types';
import {
  Button,
  Chip,
  Text,
  TextField,
  useAppTheme,
  useKeyboardHeight,
} from '../../../ui';
import { transferRepository } from '../transferService';

const systemNow = () => new Date().toISOString();

const inr = (paise: number) =>
  formatInr(paise, { showPaise: paise % 100 !== 0 });

interface TransferViewProps {
  repository: Pick<
    TransferRepository,
    | 'listAccounts'
    | 'getTransfer'
    | 'addTransfer'
    | 'updateTransfer'
    | 'deleteTransfer'
  >;
  onDone: () => void;
  /** Edit this transfer instead of adding one (adds Delete). */
  transferId?: string;
  /** "Pay card bill": To = the card owing the most, amount = what it owes. */
  payCard?: boolean;
  getNow?: () => string;
}

type Loaded =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'failed' }
  | { status: 'ready'; accounts: Account[]; editing: Transfer | null };

function warningText(
  warning: TransferWarning,
  from: Account | undefined,
  to: Account | undefined,
): string {
  // Soft warnings: balances are typed-in estimates, so Arth may be wrong.
  return warning.kind === 'exceeds_balance'
    ? `That's more than the ${inr(warning.available)} Arth has for ${
        from?.name ?? 'this account'
      }. You can still save it.`
    : `That's more than the ${inr(warning.due)} owed on ${
        to?.name ?? 'this card'
      }. It will show as a credit.`;
}

/** Move money between two of the user's own accounts, or edit/delete a move. */
export function TransferView({
  repository,
  onDone,
  transferId,
  payCard = false,
  getNow = systemNow,
}: TransferViewProps) {
  const { colors, spacing, typography } = useAppTheme();
  const keyboardHeight = useKeyboardHeight();
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const [amountText, setAmountText] = useState('');
  const [fromId, setFromId] = useState<string | null>(null);
  const [toId, setToId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  // State updates are async, so two quick taps could both see saving=false
  // and record the transfer twice. A ref changes immediately.
  const savingRef = useRef(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      repository.listAccounts(),
      transferId ? repository.getTransfer(transferId) : null,
    ])
      .then(([accounts, editing]) => {
        if (cancelled) {
          return;
        }
        setLoaded({ status: 'ready', accounts, editing });
        if (editing) {
          setAmountText(formatPaiseForInput(editing.amount));
          setFromId(editing.fromAccountId);
          setToId(editing.toAccountId);
          setNote(editing.note ?? '');
          return;
        }
        const card = payCard ? cardToPay(accounts) : null;
        // Bank first (where card bills and ATM withdrawals usually come
        // from), then any other non-card account.
        const from =
          accounts.find(a => a.kind === 'bank') ??
          accounts.find(a => a.kind !== 'credit_card') ??
          accounts.find(a => a.id !== card?.id);
        setFromId(from?.id ?? null);
        if (card) {
          setToId(card.id);
          setAmountText(formatPaiseForInput(card.balance));
        } else if (accounts.length === 2 && from) {
          // Only one other account: nothing to choose.
          setToId(accounts.find(a => a.id !== from.id)?.id ?? null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoaded({ status: transferId ? 'missing' : 'failed' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [repository, transferId, payCard]);

  if (loaded.status === 'loading') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator
          color={colors.accent}
          accessibilityLabel="Loading accounts"
        />
      </View>
    );
  }
  if (loaded.status !== 'ready') {
    return (
      <View
        style={[
          styles.center,
          { backgroundColor: colors.background, padding: spacing.lg },
        ]}
      >
        <Text variant="heading">
          {loaded.status === 'missing'
            ? 'This transfer is no longer available'
            : "Couldn't load your accounts"}
        </Text>
      </View>
    );
  }

  const { accounts, editing } = loaded;
  const from = accounts.find(a => a.id === fromId);
  const to = accounts.find(a => a.id === toId);
  const amount = parseRupeesInput(amountText);
  const noteProblem = transferNoteProblem(note);
  const warnings = transferWarnings(from, to, amount);
  const canSave =
    !!from &&
    !!to &&
    from.id !== to.id &&
    amount !== null &&
    noteProblem === null &&
    !saving;

  function pickFrom(id: string) {
    // Never the same account on both sides: picking the current To as From
    // swaps them (or takes the first other account), so Move stays usable.
    if (id === toId) {
      setToId(
        fromId && fromId !== id
          ? fromId
          : accounts.find(a => a.id !== id)?.id ?? null,
      );
    }
    setFromId(id);
    Keyboard.dismiss();
  }

  async function run(action: () => Promise<unknown>) {
    if (savingRef.current) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setFailed(false);
    try {
      await action();
      onDone();
    } catch {
      // Not logged: the error could carry account names or amounts.
      savingRef.current = false;
      setFailed(true);
      setSaving(false);
    }
  }

  function save() {
    if (!from || !to || amount === null) {
      return;
    }
    const input = {
      fromAccountId: from.id,
      toAccountId: to.id,
      amount,
      note,
      // Editing keeps the original date, as for spends.
      occurredAt: editing ? editing.occurredAt : getNow(),
    };
    run(() =>
      editing
        ? repository.updateTransfer(editing.id, input)
        : repository.addTransfer(input),
    );
  }

  function confirmDelete() {
    if (!editing) {
      return;
    }
    Alert.alert(
      'Delete this transfer?',
      'Both account balances go back to how they were before it.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => run(() => repository.deleteTransfer(editing.id)),
        },
      ],
    );
  }

  if (accounts.length < 2) {
    return (
      <View
        style={[
          styles.center,
          { backgroundColor: colors.background, padding: spacing.lg },
        ]}
        testID="transfer-needs-accounts"
      >
        <Text variant="heading" style={styles.centerText}>
          Add another account first
        </Text>
        <Text tone="textMuted" style={styles.centerText}>
          Moving money needs two accounts, for example a bank account and Cash.
        </Text>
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
        <Text variant="caption" tone="textMuted">
          Moving money between your own accounts isn't spending or income, so it
          doesn't change what you've spent. Only the two balances change.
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
            autoFocus={!editing && !payCard}
            maxLength={14}
            accessibilityLabel="Amount in rupees"
            testID="transfer-amount"
            style={[typography.display, styles.amount, { color: colors.text }]}
          />
        </View>
        {amountText !== '' && amount === null ? (
          <Text variant="caption" tone="negative">
            Enter an amount up to ₹1 crore, with at most 2 decimals.
          </Text>
        ) : null}

        <View
          style={{ gap: spacing.sm }}
          accessibilityRole="radiogroup"
          accessibilityLabel="From"
        >
          <Text variant="label" tone="textMuted">
            From
          </Text>
          <View style={[styles.wrap, { gap: spacing.sm }]}>
            {accounts.map(account => (
              <Chip
                key={account.id}
                label={account.name}
                selected={account.id === fromId}
                onPress={() => pickFrom(account.id)}
              />
            ))}
          </View>
        </View>

        <View
          style={{ gap: spacing.sm }}
          accessibilityRole="radiogroup"
          accessibilityLabel="To"
        >
          <Text variant="label" tone="textMuted">
            To
          </Text>
          <View style={[styles.wrap, { gap: spacing.sm }]} testID="to-chips">
            {/* The From account isn't offered, so both sides always differ. */}
            {accounts
              .filter(account => account.id !== fromId)
              .map(account => (
                <Chip
                  key={account.id}
                  label={account.name}
                  selected={account.id === toId}
                  onPress={() => {
                    setToId(account.id);
                    Keyboard.dismiss();
                  }}
                />
              ))}
          </View>
          {to?.kind === 'credit_card' ? (
            <Text variant="caption" tone="textMuted" testID="card-due-estimate">
              Arth's estimate of what you owe on {to.name}:{' '}
              {inr(Math.max(0, to.balance))}, based on what you've logged.
              Paying lowers it, and isn't counted as spending again.
            </Text>
          ) : null}
        </View>

        <TextField
          value={note}
          onChangeText={setNote}
          placeholder="Note (optional), e.g. ATM"
          maxLength={MAX_TRANSFER_NOTE_LENGTH}
          returnKeyType="done"
          accessibilityLabel="Note"
          testID="transfer-note"
        />
        {noteProblem ? (
          <Text variant="caption" tone="negative">
            {transferProblemText(noteProblem)}.
          </Text>
        ) : null}

        {warnings.map(w => (
          <Text
            key={w.kind}
            variant="caption"
            tone="warning"
            accessibilityLiveRegion="polite"
            testID={`transfer-warning-${w.kind}`}
          >
            {warningText(w, from, to)}
          </Text>
        ))}

        {failed ? (
          <Text tone="negative" accessibilityLiveRegion="polite">
            Couldn't save. Please try again.
          </Text>
        ) : null}
      </ScrollView>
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
            editing
              ? 'Save changes'
              : amount === null
              ? 'Move money'
              : `Move ${inr(amount)}`
          }
          onPress={save}
          disabled={!canSave}
          testID="save-transfer"
        />
        {editing ? (
          <Button
            label="Delete transfer"
            variant="danger"
            onPress={confirmDelete}
            disabled={saving}
            testID="delete-transfer"
          />
        ) : null}
      </View>
    </View>
  );
}

export function TransferScreen({
  navigation,
  route,
}: RootStackScreenProps<'Transfer'>) {
  const transferId = route.params?.transferId;
  const payCard = route.params?.payCard ?? false;
  // The navigator's static title says "Move money".
  useLayoutEffect(() => {
    if (transferId) {
      navigation.setOptions({ title: 'Edit transfer' });
    } else if (payCard) {
      navigation.setOptions({ title: 'Pay card bill' });
    }
  }, [navigation, transferId, payCard]);
  return (
    <TransferView
      repository={transferRepository}
      transferId={transferId}
      payCard={payCard}
      onDone={() => navigation.goBack()}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  centerText: { textAlign: 'center' },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  amount: { flex: 1, padding: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
