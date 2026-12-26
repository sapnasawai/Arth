import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import {
  monthAbbr,
  monthKeyOf,
  recentMonthKeys,
  toIstDate,
} from '../../../core/dates';
import { generateInsights, monthSummary } from '../../../core/insights';
import { formatInr } from '../../../core/money';
import {
  CATEGORY_IDS,
  type MonthKey,
  type Transaction,
} from '../../../core/types';
import { getAppDatabase } from '../../../data/db/appDatabase';
import { createLocalDashboardRepository } from '../../../data/repositories/localDashboardRepository';
import type { RootStackScreenProps } from '../../../navigation/types';
import {
  Card,
  Chip,
  Screen,
  SectionHeader,
  Text,
  categoryColor,
  categoryLabel,
  useAppTheme,
} from '../../../ui';
import { insightText } from '../insightText';

const repository = createLocalDashboardRepository(getAppDatabase);
const systemNow = () => new Date().toISOString();
const MASK = '₹ ••••';

interface MonthlySummaryViewProps {
  transactions: Transaction[];
  now: string;
  /** Mirrors "Hide amounts" on Home. */
  hidden?: boolean;
}

/** Totals, categories and insights for one of the last six IST months. */
export function MonthlySummaryView({
  transactions,
  now,
  hidden = false,
}: MonthlySummaryViewProps) {
  const { spacing } = useAppTheme();
  const inr = (paise: number) => (hidden ? MASK : formatInr(paise));
  const months = recentMonthKeys(now, 6);
  const current = monthKeyOf(now);
  const [month, setMonth] = useState<MonthKey>(current);
  const isCurrent = month === current;
  // The current month is compared with the same days of last month.
  const summary = monthSummary(
    transactions,
    month,
    isCurrent ? { throughDay: toIstDate(now).day } : {},
  );
  const insights = isCurrent
    ? generateInsights(transactions, now, {
        ignoreMerchants: CATEGORY_IDS.map(categoryLabel),
      })
    : [];
  const versus = summary.partial ? 'the same days last month' : 'last month';

  function changeText(amount: number, previous: number): string {
    if (previous <= 0) {
      return amount > 0 ? `none ${versus}` : '';
    }
    const diff = amount - previous;
    if (diff === 0) {
      return `same as ${versus}`;
    }
    return `${inr(Math.abs(diff))} ${
      diff > 0 ? 'more' : 'less'
    } than ${versus}`;
  }

  const spentLine = (() => {
    if (summary.previousSpent <= 0) {
      return `Nothing was logged for ${versus}.`;
    }
    return `Spent ${changeText(summary.spent, summary.previousSpent)} (${inr(
      summary.previousSpent,
    )}).`;
  })();

  return (
    <Screen testID="monthly-summary">
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Month"
        style={[styles.wrap, { gap: spacing.sm }]}
      >
        {months.map(m => (
          <Chip
            key={m}
            label={monthAbbr(m)}
            selected={m === month}
            onPress={() => setMonth(m)}
          />
        ))}
      </View>

      <Card style={{ gap: spacing.sm }} testID="summary-totals">
        <Text variant="label" tone="textMuted">
          {monthAbbr(month)} {month.slice(0, 4)}
          {isCurrent ? ' so far' : ''}
        </Text>
        {/* Only once some income is logged for the month: many people log
            just their spends, and "income − spent" with no income would read
            as overspending every month. */}
        {summary.income > 0 ? (
          <View style={styles.row}>
            <Text style={styles.flex}>Income</Text>
            <Text tabular tone="positive">
              {inr(summary.income)}
            </Text>
          </View>
        ) : null}
        <View style={styles.row}>
          <Text style={styles.flex}>Spent</Text>
          <Text tabular>
            {summary.spent < 0 && !hidden
              ? `${formatInr(-summary.spent)} refunded`
              : inr(summary.spent)}
          </Text>
        </View>
        {summary.income > 0 ? (
          <View style={styles.row}>
            <Text variant="label" style={styles.flex}>
              {summary.leftOver >= 0 ? 'Left over' : 'Spent more than came in'}
            </Text>
            <Text
              variant="label"
              tabular
              tone={summary.leftOver >= 0 ? 'positive' : 'negative'}
            >
              {inr(Math.abs(summary.leftOver))}
            </Text>
          </View>
        ) : null}
        <Text variant="caption" tone="textMuted">
          {spentLine} Income and spending as you've logged them, not bank
          figures.
          {summary.income > 0
            ? ''
            : ' Log income (+ Add → Income) to see what was left over.'}
        </Text>
      </Card>

      {insights.length > 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <Text variant="heading">Worth knowing</Text>
          {insights.map(insight => (
            <Text key={insight.kind}>• {insightText(insight, hidden)}</Text>
          ))}
        </Card>
      ) : null}

      <SectionHeader title="By category" />
      <Card>
        {summary.categories.length === 0 ? (
          <Text tone="textMuted">No spending logged for this month.</Text>
        ) : (
          summary.categories.map(c => (
            <View
              key={c.categoryId}
              accessible
              accessibilityLabel={`${categoryLabel(c.categoryId)}, ${inr(
                c.amount,
              )}, ${changeText(c.amount, c.previous)}`}
              style={[styles.row, { paddingVertical: spacing.sm }]}
            >
              <View
                style={[
                  styles.dot,
                  { backgroundColor: categoryColor(c.categoryId) },
                ]}
              />
              <View style={styles.flex}>
                <Text>{categoryLabel(c.categoryId)}</Text>
                <Text variant="caption" tone="textMuted">
                  {changeText(c.amount, c.previous)}
                </Text>
              </View>
              <Text tabular>{inr(c.amount)}</Text>
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}

export function MonthlySummaryScreen({
  route,
}: RootStackScreenProps<'MonthlySummary'>) {
  const { colors } = useAppTheme();
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const [failed, setFailed] = useState(false);
  useFocusEffect(
    useCallback(() => {
      repository
        .getDashboardData()
        .then(data => setTransactions(data.transactions))
        .catch(() => setFailed(true));
    }, []),
  );
  if (!transactions) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {failed ? (
          <Text variant="heading">Couldn't load your summary</Text>
        ) : (
          <ActivityIndicator
            color={colors.accent}
            accessibilityLabel="Loading summary"
          />
        )}
      </View>
    );
  }
  return (
    <MonthlySummaryView
      transactions={transactions}
      now={systemNow()}
      hidden={route.params?.hidden ?? false}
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
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
