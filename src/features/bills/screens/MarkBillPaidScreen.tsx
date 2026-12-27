import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  formatShortDate,
  monthAbbr,
  recentMonthKeys,
} from '../../../core/dates';
import { looksLikeCardBillPayment } from '../../../core/transfers';
import { formatPaiseForInput, parseRupeesInput } from '../../../core/money';
import type { Account, MonthKey, RecurringBill } from '../../../core/types';
import type { BillRepository } from '../../../data/repositories/billRepository';
import type { Expense } from '../../../data/repositories/transactionRepository';
import type { RootStackScreenProps } from '../../../navigation/types';
import {
  Button,
  Card,
  Chip,
  SectionHeader,
  Text,
  TextField,
  useAppTheme,
  useKeyboardHeight,
} from '../../../ui';
import { billRepository } from '../billsService';
import { inr } from '../billText';

interface MarkBillPaidViewProps {
  repository: Pick<
    BillRepository,
    | 'getBillsData'
    | 'listLinkCandidates'
    | 'markPaidWithNewSpend'
    | 'markPaidWithExisting'
  >;
  billId: string;
  onDone: () => void;
  getNow?: () => string;
  /** For a bill that looks like a card bill: record it as a transfer instead (F1). */
  onRecordAsTransfer?: () => void;
}

type Loaded = {
  bill: RecurringBill;
  accounts: Account[];
  candidates: Expense[];
  /** Months the user can mark: last month (if never marked) and this month. */
  months: MonthKey[];
};

const systemNow = () => new Date().toISOString();

/**
 * Mark this month's bill paid: record the payment as a new spend, or pick a
 * spend already logged (O9) so the money counts once.
 */
export function MarkBillPaidView({
  repository,
  billId,
  onDone,
  getNow = systemNow,
  onRecordAsTransfer,
}: MarkBillPaidViewProps) {
  const { colors, spacing } = useAppTheme();
  const keyboardHeight = useKeyboardHeight();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [amountText, setAmountText] = useState('');
  const [accountId, setAccountId] = useState('');
  const [month, setMonth] = useState<MonthKey>('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    Promise.all([
      repository.getBillsData(),
      repository.listLinkCandidates(billId),
    ])
      .then(([data, candidates]) => {
        const bill = data.bills.find(b => b.id === billId);
        if (!bill) {
          setFailed(true);
          return;
        }
        // Fixed when the screen opens and sent with the action, so a tap just
        // after midnight still marks the month shown here.
        const [previous, current] = recentMonthKeys(getNow(), 2);
        const previousUnmarked = !data.payments.some(
          p => p.billId === billId && p.month === previous,
        );
        setLoaded({
          bill,
          accounts: data.accounts,
          candidates,
          months: previousUnmarked ? [previous, current] : [current],
        });
        setMonth(current);
        setAmountText(formatPaiseForInput(bill.amount));
        setAccountId(
          data.accounts.find(a => a.kind === 'bank')?.id ??
            data.accounts[0]?.id ??
            '',
        );
      })
      .catch(() => setFailed(true));
  }, [repository, billId, getNow]);

  const amount = parseRupeesInput(amountText);

  async function run(action: () => Promise<void>) {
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

  if (!loaded) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {failed ? (
          <Text variant="heading">This bill is no longer available</Text>
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </View>
    );
  }

  const { bill, accounts, candidates, months } = loaded;
  const differs = amount !== null && amount !== bill.amount;
  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      >
        <Text variant="heading" accessibilityRole="header">
          {bill.name}
        </Text>
        <Text tone="textMuted">Expected {inr(bill.amount)} a month.</Text>
        {looksLikeCardBillPayment(bill.name) ? (
          <View style={{ gap: spacing.sm }} testID="card-bill-warning">
            <Text variant="caption" tone="warning">
              This looks like a credit card bill. What you bought on the card
              already counts as spending, so recording the payment as a spend
              counts it twice. Record it as a card payment (a transfer) instead.
              That doesn't mark this bill paid, so you may want to delete this
              bill.
            </Text>
            {onRecordAsTransfer ? (
              <Button
                label="Record as card payment (transfer)"
                variant="secondary"
                onPress={onRecordAsTransfer}
                testID="record-as-transfer"
              />
            ) : null}
          </View>
        ) : null}
        {months.length > 1 ? (
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Which month is this payment for?"
            style={{ gap: spacing.sm }}
          >
            <Text variant="label" tone="textMuted">
              Which month is this payment for?
            </Text>
            <View style={[styles.wrap, { gap: spacing.sm }]}>
              {months.map(m => (
                <Chip
                  key={m}
                  label={`${monthAbbr(m)}'s bill`}
                  selected={m === month}
                  onPress={() => setMonth(m)}
                />
              ))}
            </View>
            <Text variant="caption" tone="textMuted">
              Paying last month's bill late keeps this month's bill counted.
              Either way, the money counts in the month it was paid.
            </Text>
          </View>
        ) : null}

        {candidates.length > 0 ? (
          <>
            <SectionHeader title="Already logged it?" />
            <Text variant="caption" tone="textMuted">
              Pick the spend so it counts once.
            </Text>
            {candidates.map(tx => (
              <Pressable
                key={tx.id}
                onPress={() =>
                  run(() =>
                    repository.markPaidWithExisting(billId, tx.id, month),
                  )
                }
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel={`Use ${tx.merchant}, ${inr(
                  tx.amount,
                )} on ${formatShortDate(tx.occurredAt)}`}
                testID={`link-${tx.id}`}
              >
                <Card style={styles.candidate}>
                  <Text style={styles.flex} numberOfLines={1}>
                    {tx.merchant} · {formatShortDate(tx.occurredAt)}
                  </Text>
                  <Text tabular>{inr(tx.amount)}</Text>
                </Card>
              </Pressable>
            ))}
            <SectionHeader title="Or record the payment" />
          </>
        ) : null}

        <TextField
          value={amountText}
          onChangeText={setAmountText}
          placeholder="Amount paid (₹)"
          keyboardType="decimal-pad"
          maxLength={14}
          accessibilityLabel="Amount paid in rupees"
          testID="paid-amount"
        />
        {amountText !== '' && amount === null ? (
          <Text variant="caption" tone="negative">
            Enter an amount up to ₹1 crore, with at most 2 decimals.
          </Text>
        ) : differs ? (
          <Text variant="caption" tone="textMuted">
            {inr(Math.abs(amount - bill.amount))}{' '}
            {amount < bill.amount ? 'less' : 'more'} than expected. The bill
            will still count as paid.
          </Text>
        ) : null}
        {accounts.length > 1 ? (
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Paid from"
            style={{ gap: spacing.sm }}
          >
            <Text variant="label" tone="textMuted">
              Paid from
            </Text>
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
        {failed ? (
          <Text tone="negative" accessibilityLiveRegion="polite">
            Couldn't save. Please try again.
          </Text>
        ) : null}
      </ScrollView>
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
              ? 'Record payment'
              : `Record payment · ${inr(amount)}`
          }
          onPress={() =>
            amount !== null &&
            run(() =>
              repository.markPaidWithNewSpend(billId, {
                amount,
                accountId,
                month,
              }),
            )
          }
          disabled={amount === null || accountId === '' || saving}
          testID="record-payment"
        />
      </View>
    </View>
  );
}

export function MarkBillPaidScreen({
  navigation,
  route,
}: RootStackScreenProps<'MarkBillPaid'>) {
  return (
    <MarkBillPaidView
      repository={billRepository}
      billId={route.params.billId}
      onDone={() => navigation.goBack()}
      onRecordAsTransfer={() =>
        navigation.replace('Transfer', { payCard: true })
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  candidate: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
