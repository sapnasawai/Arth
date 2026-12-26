import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import {
  billsThisMonth,
  committedBillsTotal,
  type BillThisMonth,
} from '../../../core/bills';
import { toIstDate } from '../../../core/dates';
import type {
  BillsData,
  BillRepository,
} from '../../../data/repositories/billRepository';
import type { RootStackScreenProps } from '../../../navigation/types';
import {
  Button,
  Card,
  Screen,
  Text,
  categoryLabel,
  useAppTheme,
} from '../../../ui';
import { billRepository } from '../billsService';
import { billStatusText, inr, ordinal } from '../billText';

interface BillsViewProps {
  data: BillsData;
  now: string;
  onAdd: () => void;
  onEdit: (billId: string) => void;
  onMarkPaid: (billId: string) => void;
  onUnmark: (row: BillThisMonth) => void;
}

const STATUS_TONE = {
  overdue: 'negative',
  due_today: 'warning',
  upcoming: 'textMuted',
  paid: 'positive',
} as const;

export function BillsView({
  data,
  now,
  onAdd,
  onEdit,
  onMarkPaid,
  onUnmark,
}: BillsViewProps) {
  const { spacing } = useAppTheme();
  const rows = billsThisMonth(data.bills, data.payments, now);
  const today = toIstDate(now).day;
  const committed = committedBillsTotal(rows);

  return (
    <Screen testID="bills">
      <Text tone="textMuted">
        {rows.length === 0
          ? 'Add rent, EMIs and subscriptions. Until you mark a bill paid, its amount is held back from what is safe to spend.'
          : committed > 0
          ? `${inr(
              committed,
            )} held back from safe-to-spend for bills not marked paid.`
          : 'All bills are paid this month.'}
      </Text>
      {rows.map(row => {
        const { bill } = row;
        const status = billStatusText(row, today);
        return (
          <Card
            key={bill.id}
            style={{ gap: spacing.sm }}
            testID={`bill-${bill.id}`}
          >
            <Pressable
              onPress={() => onEdit(bill.id)}
              accessibilityRole="button"
              accessibilityLabel={`${bill.name}, ${inr(
                bill.amount,
              )}, due on the ${ordinal(row.dueDay)}, ${categoryLabel(
                bill.categoryId,
              )}. ${status}. Edit bill`}
            >
              <View style={styles.header}>
                <Text variant="heading" style={styles.flex} numberOfLines={1}>
                  {bill.name}
                </Text>
                <Text tabular>{inr(bill.amount)}</Text>
              </View>
              <Text variant="caption" tone="textMuted">
                Due on the {ordinal(row.dueDay)} ·{' '}
                {categoryLabel(bill.categoryId)}
              </Text>
            </Pressable>
            <Text variant="label" tone={STATUS_TONE[row.status]}>
              {status}
            </Text>
            {row.status === 'paid' ? (
              <Button
                label="Mark unpaid"
                variant="secondary"
                onPress={() => onUnmark(row)}
                accessibilityLabel={`Mark ${bill.name} unpaid`}
                testID={`unmark-${bill.id}`}
              />
            ) : (
              <Button
                label="Mark paid"
                onPress={() => onMarkPaid(bill.id)}
                accessibilityLabel={`Mark ${bill.name} paid`}
                testID={`mark-paid-${bill.id}`}
              />
            )}
          </Card>
        );
      })}
      <Button
        label="Add a bill"
        variant="secondary"
        onPress={onAdd}
        testID="add-bill"
      />
    </Screen>
  );
}

export function BillsScreen({
  navigation,
  repository = billRepository,
}: RootStackScreenProps<'Bills'> & { repository?: BillRepository }) {
  const { colors } = useAppTheme();
  const [data, setData] = useState<BillsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => new Date().toISOString());

  const load = useCallback(() => {
    setNow(new Date().toISOString());
    repository
      .getBillsData()
      .then(loaded => {
        setData(loaded);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, [repository]);
  useFocusEffect(load);

  if (!data) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {failed ? (
          <Text variant="heading">Couldn't load your bills</Text>
        ) : (
          <ActivityIndicator
            color={colors.accent}
            accessibilityLabel="Loading bills"
          />
        )}
      </View>
    );
  }

  return (
    <BillsView
      data={data}
      now={now}
      onAdd={() => navigation.navigate('EditBill', {})}
      onEdit={billId => navigation.navigate('EditBill', { billId })}
      onMarkPaid={billId => navigation.navigate('MarkBillPaid', { billId })}
      onUnmark={row =>
        Alert.alert(
          `Mark ${row.bill.name} unpaid?`,
          'Its amount will be held back from safe-to-spend again. The spend you logged stays in your transactions, so it counts twice until you delete it there.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Mark unpaid',
              onPress: () => {
                repository
                  .unmarkPaid(row.bill.id)
                  .then(load, () => setFailed(true));
              },
            },
          ],
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
