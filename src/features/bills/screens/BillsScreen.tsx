import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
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
  ICON_TILE_SIZE,
  ListRow,
  ListSection,
  Screen,
  Text,
  categoryIcon,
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
      {rows.length > 0 ? (
        <ListSection title="This month" separatorInset="leading">
          {rows.map(row => {
            const { bill } = row;
            const status = billStatusText(row, today);
            return (
              <View key={bill.id} testID={`bill-${bill.id}`}>
                <ListRow
                  icon={categoryIcon(bill.categoryId)}
                  title={bill.name}
                  subtitle={`Due on the ${ordinal(
                    row.dueDay,
                  )} · ${categoryLabel(bill.categoryId)}`}
                  wrap
                  onPress={() => onEdit(bill.id)}
                  accessibilityLabel={`${bill.name}, ${inr(
                    bill.amount,
                  )}, due on the ${ordinal(row.dueDay)}, ${categoryLabel(
                    bill.categoryId,
                  )}. ${status}. Edit bill`}
                  trailing={
                    <Text tabular style={styles.amount}>
                      {inr(bill.amount)}
                    </Text>
                  }
                >
                  <Text variant="label" tone={STATUS_TONE[row.status]}>
                    {status}
                  </Text>
                </ListRow>
                {/* Under the text column, so the action lines up with the
                    bill it belongs to. */}
                <View
                  style={{
                    paddingLeft: spacing.lg + ICON_TILE_SIZE + spacing.md,
                    paddingRight: spacing.lg,
                    paddingBottom: spacing.md,
                  }}
                >
                  {row.status === 'paid' ? (
                    <Button
                      compact
                      label="Mark unpaid"
                      variant="secondary"
                      onPress={() => onUnmark(row)}
                      accessibilityLabel={`Mark ${bill.name} unpaid`}
                      testID={`unmark-${bill.id}`}
                    />
                  ) : (
                    <Button
                      compact
                      label="Mark paid"
                      onPress={() => onMarkPaid(bill.id)}
                      accessibilityLabel={`Mark ${bill.name} paid`}
                      testID={`mark-paid-${bill.id}`}
                    />
                  )}
                </View>
              </View>
            );
          })}
        </ListSection>
      ) : null}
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
  const { colors, spacing } = useAppTheme();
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
      <View
        style={[
          styles.center,
          {
            backgroundColor: colors.background,
            padding: spacing.xl,
            gap: spacing.md,
          },
        ]}
      >
        {failed ? (
          <>
            <Text variant="heading" accessibilityRole="header">
              Couldn't load your bills
            </Text>
            <Button
              label="Try again"
              variant="secondary"
              onPress={load}
              testID="bills-retry"
            />
          </>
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
                // The list is already on screen, so a failure flag alone would
                // show nothing; tell the user directly.
                repository
                  .unmarkPaid(row.bill.id)
                  .then(load, () =>
                    Alert.alert("Couldn't update the bill. Please try again."),
                  );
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
  },
  amount: { flexShrink: 1, maxWidth: '45%', textAlign: 'right' },
});
