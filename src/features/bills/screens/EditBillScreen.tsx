import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  View,
  TextInput,
} from 'react-native';
import { formatPaiseForInput, parseRupeesInput } from '../../../core/money';
import { CATEGORY_IDS, type CategoryId } from '../../../core/types';
import type { BillRepository } from '../../../data/repositories/billRepository';
import type { RootStackScreenProps } from '../../../navigation/types';
import {
  Button,
  Chip,
  FormFooter,
  Text,
  TextField,
  categoryIcon,
  categoryLabel,
  useAnnounce,
  useAppTheme,
} from '../../../ui';
import { billRepository } from '../billsService';
import { inr } from '../billText';

interface EditBillViewProps {
  repository: Pick<
    BillRepository,
    'getBillsData' | 'addBill' | 'updateBill' | 'deleteBill'
  >;
  /** Absent: a new bill. */
  billId?: string;
  onDone: () => void;
}

function parseDueDay(text: string): number | null {
  if (!/^\d{1,2}$/.test(text.trim())) {
    return null;
  }
  const day = Number(text);
  return day >= 1 && day <= 31 ? day : null;
}

/** Add or edit a monthly bill: name, expected amount, due day, category. */
export function EditBillView({
  repository,
  billId,
  onDone,
}: EditBillViewProps) {
  const { colors, spacing } = useAppTheme();
  const [loaded, setLoaded] = useState(billId === undefined);
  const [name, setName] = useState('');
  const amountRef = useRef<ComponentRef<typeof TextInput>>(null);
  const dueDayRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [amountText, setAmountText] = useState('');
  const [dueDayText, setDueDayText] = useState('');
  const [categoryId, setCategoryId] = useState<CategoryId>('bills');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!billId) {
      return;
    }
    repository
      .getBillsData()
      .then(data => {
        const bill = data.bills.find(b => b.id === billId);
        if (bill) {
          setName(bill.name);
          setAmountText(formatPaiseForInput(bill.amount));
          setDueDayText(String(bill.dueDay));
          setCategoryId(bill.categoryId);
        }
        setLoaded(true);
      })
      .catch(() => {
        setFailed(true);
        setLoaded(true);
      });
  }, [repository, billId]);

  const amount = parseRupeesInput(amountText);
  const dueDay = parseDueDay(dueDayText);
  const canSave =
    name.trim() !== '' && amount !== null && dueDay !== null && !saving;
  const amountError =
    amountText !== '' && amount === null
      ? 'Enter an amount up to ₹1 crore, with at most 2 decimals.'
      : null;
  const dueDayError =
    dueDayText !== '' && dueDay === null
      ? 'Enter a day from 1 to 31. In shorter months, a later day becomes the last day.'
      : null;
  const saveError = failed ? "Couldn't save. Please try again." : null;
  useAnnounce(amountError);
  useAnnounce(dueDayError);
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
    if (amount === null || dueDay === null) {
      return;
    }
    const input = { name, amount, dueDay, categoryId };
    run(() =>
      billId ? repository.updateBill(billId, input) : repository.addBill(input),
    );
  }

  function confirmDelete() {
    if (!billId) {
      return;
    }
    Alert.alert(
      `Delete ${name.trim() || 'this bill'}?`,
      'It will no longer be held back from safe-to-spend. Spends you logged for it stay in your transactions.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => run(() => repository.deleteBill(billId)),
        },
      ],
    );
  }

  if (!loaded) {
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
        <View style={{ gap: spacing.xs }}>
          <Text variant="label" tone="textMuted">
            Name
          </Text>
          <TextField
            value={name}
            onChangeText={setName}
            placeholder="e.g. Rent"
            maxLength={60}
            accessibilityLabel="Bill name"
            testID="bill-name"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => amountRef.current?.focus()}
          />
        </View>
        <View style={{ gap: spacing.xs }}>
          <Text variant="label" tone="textMuted">
            Expected amount (₹)
          </Text>
          <TextField
            value={amountText}
            onChangeText={setAmountText}
            placeholder="0"
            keyboardType="decimal-pad"
            maxLength={14}
            accessibilityLabel="Expected amount in rupees"
            testID="bill-amount"
            ref={amountRef}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => dueDayRef.current?.focus()}
          />
          {amountError ? (
            <Text
              variant="caption"
              tone="negative"
              accessibilityLiveRegion="polite"
            >
              {amountError}
            </Text>
          ) : null}
        </View>
        <View style={{ gap: spacing.xs }}>
          <Text variant="label" tone="textMuted">
            Due day of the month (1–31)
          </Text>
          <TextField
            value={dueDayText}
            onChangeText={setDueDayText}
            placeholder="e.g. 5"
            keyboardType="number-pad"
            maxLength={2}
            accessibilityLabel="Due day of the month, 1 to 31"
            testID="bill-due-day"
            ref={dueDayRef}
          />
          {dueDayError ? (
            <Text
              variant="caption"
              tone="negative"
              accessibilityLiveRegion="polite"
            >
              {dueDayError}
            </Text>
          ) : null}
        </View>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Category"
          style={{ gap: spacing.sm }}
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
                onPress={() => setCategoryId(id)}
              />
            ))}
          </View>
        </View>
        {failed ? (
          <Text tone="negative" accessibilityLiveRegion="polite">
            {saveError}
          </Text>
        ) : null}
      </ScrollView>
      <FormFooter>
        <Button
          label={amount === null ? 'Save bill' : `Save bill · ${inr(amount)}`}
          onPress={save}
          disabled={!canSave}
          testID="save-bill"
        />
        {billId ? (
          <Button
            label="Delete bill"
            variant="danger"
            onPress={confirmDelete}
            disabled={saving}
            testID="delete-bill"
          />
        ) : null}
      </FormFooter>
    </View>
  );
}

export function EditBillScreen({
  navigation,
  route,
}: RootStackScreenProps<'EditBill'>) {
  return (
    <EditBillView
      repository={billRepository}
      billId={route.params.billId}
      onDone={() => navigation.goBack()}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
