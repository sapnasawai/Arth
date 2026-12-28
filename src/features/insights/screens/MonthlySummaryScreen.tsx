import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import {
  earliestMonth,
  monthAnalytics,
  shiftMonth,
  type AnalyticsCategory,
} from '../../../core/analytics';
import { monthAbbr, monthKeyOf } from '../../../core/dates';
import { generateInsights } from '../../../core/insights';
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
  BarChart,
  Card,
  Button,
  HorizontalBar,
  Screen,
  SectionHeader,
  Text,
  categoryColor,
  categoryLabel,
  useAnnounce,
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

const monthName = (month: MonthKey) =>
  `${monthAbbr(month)} ${month.slice(0, 4)}`;

/**
 * "Where did my money go": totals, categories, a day-by-day strip and a
 * six-month trend for one IST month, from the first record's month to now.
 */
export function MonthlySummaryView({
  transactions,
  now,
  hidden = false,
}: MonthlySummaryViewProps) {
  const { colors, radii, spacing } = useAppTheme();
  const inr = (paise: number) => (hidden ? MASK : formatInr(paise));
  // A net refund reads as "₹300 refunded", never "−₹300".
  const net = (paise: number) =>
    paise < 0 && !hidden ? `${formatInr(-paise)} refunded` : inr(paise);
  const current = monthKeyOf(now);
  const first = earliestMonth(transactions) ?? current;
  const [selected, setSelected] = useState<MonthKey>(current);
  // Set only by the arrows, so VoiceOver hears the new month after a tap but
  // nothing on first render (Android reads the title's live region).
  const [steppedTo, setSteppedTo] = useState<string | null>(null);
  useAnnounce(steppedTo);
  // If the device clock moves back while the screen is open, the selected
  // month could be "in the future"; show the current month instead.
  const month = selected > current ? current : selected;
  const canGoBack = month > first;
  const canGoForward = month < current;
  const row = [styles.row, { gap: spacing.sm }];
  function step(by: number) {
    const next = shiftMonth(month, by);
    setSelected(next);
    setSteppedTo(monthName(next));
  }

  const a = monthAnalytics(transactions, month, now);
  const insights = a.isCurrent
    ? generateInsights(transactions, now, {
        ignoreMerchants: CATEGORY_IDS.map(categoryLabel),
      })
    : [];
  // What the month is compared with, after "than"/"as", and as a time phrase.
  const versus = !a.partial
    ? 'last month'
    : a.previousWhole
    ? `all of ${monthAbbr(a.previousMonth)}`
    : 'the same days last month';
  const over = versus === 'last month' ? versus : `over ${versus}`;

  function changeText(amount: number, previous: number): string {
    if (previous < 0) {
      // Last time this was a net refund: a "more/less" comparison means nothing.
      return `${inr(-previous)} refunded ${over}`;
    }
    if (previous === 0) {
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

  const spentLine = !a.previousHasRecords
    ? `No spending logged ${over}.`
    : a.previousSpent < 0
    ? `${inr(-a.previousSpent)} refunded ${over}.`
    : a.previousSpent === 0
    ? `Spends and refunds cancelled out ${over}.`
    : `Spent ${changeText(a.spent, a.previousSpent)} (${inr(
        a.previousSpent,
      )}).`;

  // Never "0%" next to a real amount.
  const percent = (share: number) =>
    share > 0 && share < 0.005 ? '<1%' : `${Math.round(share * 100)}%`;

  const categoryCaption = (c: AnalyticsCategory) =>
    c.net > 0
      ? [`${percent(c.share)} of spending`, changeText(c.net, c.previous)]
          .filter(Boolean)
          .join(' · ')
      : `${inr(-c.net)} refunded`;

  const spendDays = a.daily.filter(d => !d.future && d.net > 0).length;
  // Display only: a whole-paise average, formatted to the rupee.
  const dailyAverage = Math.round(a.spent / a.throughDay);
  const dayName = (day: number) => `${day} ${monthAbbr(month)}`;
  const highestText = a.highestDay
    ? `Highest: ${dayName(a.highestDay.day)}, ${inr(a.highestDay.net)}`
    : 'No spending logged on any day yet';
  const dailySummary = [
    `Daily spending, ${monthName(month)}${a.isCurrent ? ' so far' : ''}.`,
    `${highestText}.`,
    `Spent on ${spendDays} of ${a.throughDay} days.`,
    a.spent > 0 ? `Average ${inr(dailyAverage)} a day.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const trendHasIncome = a.trend.some(t => t.income > 0);
  const trendSummary = `Spending over six months: ${a.trend
    .map(t => `${monthName(t.month)} ${net(t.spent)}`)
    .join(', ')}.`;

  const stepButton = (
    label: string,
    glyph: string,
    enabled: boolean,
    onPress: () => void,
    testID: string,
  ) => (
    <Pressable
      onPress={onPress}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      hitSlop={8}
      testID={testID}
      style={[
        styles.step,
        {
          borderRadius: radii.pill,
          borderColor: colors.borderStrong,
          backgroundColor: colors.surface,
        },
        !enabled && styles.disabled,
      ]}
    >
      <Text variant="heading" tone="accent">
        {glyph}
      </Text>
    </Pressable>
  );

  return (
    <Screen testID="monthly-summary">
      <View style={[styles.row, { gap: spacing.md }]}>
        {stepButton(
          'Previous month',
          '‹',
          canGoBack,
          () => step(-1),
          'month-previous',
        )}
        <Text
          variant="title"
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={[styles.flex, styles.centerText]}
          testID="month-title"
        >
          {monthName(month)}
        </Text>
        {stepButton(
          'Next month',
          '›',
          canGoForward,
          () => step(1),
          'month-next',
        )}
      </View>

      <Card style={{ gap: spacing.sm }} testID="summary-totals">
        <Text variant="label" tone="textMuted">
          {monthName(month)}
          {a.isCurrent ? ' so far' : ''}
        </Text>
        {/* Only once some income is logged for the month: many people log
            just their spends, and "income − spent" with no income would read
            as overspending every month. */}
        {a.income > 0 ? (
          <View style={row}>
            <Text style={styles.flex}>Income</Text>
            <Text tabular tone="positive">
              {inr(a.income)}
            </Text>
          </View>
        ) : null}
        <View style={row}>
          <Text style={styles.flex}>Spent</Text>
          <Text tabular>{net(a.spent)}</Text>
        </View>
        {a.income > 0 ? (
          <View style={row}>
            <Text variant="label" style={styles.flex}>
              {a.leftOver >= 0 ? 'Left over' : 'Spent more than came in'}
            </Text>
            <Text
              variant="label"
              tabular
              tone={a.leftOver >= 0 ? 'positive' : 'negative'}
            >
              {inr(Math.abs(a.leftOver))}
            </Text>
          </View>
        ) : null}
        <Text variant="caption" tone="textMuted">
          {spentLine} Income and spending as you've logged them, not bank
          figures.
          {a.income > 0
            ? ''
            : ' Log income (+ Add → Income) to see what was left over.'}
        </Text>
      </Card>

      {insights.length > 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <Text variant="heading" accessibilityRole="header">
            Worth knowing
          </Text>
          {insights.map(insight => (
            <View key={insight.kind} style={[row, styles.top]}>
              {/* Visual bullet only; screen readers would say "bullet". */}
              <Text accessibilityElementsHidden importantForAccessibility="no">
                •
              </Text>
              <Text style={styles.flex}>{insightText(insight, hidden)}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      <SectionHeader title="Where it went" />
      <Card testID="category-breakdown">
        {a.categories.length === 0 ? (
          <Text tone="textMuted">No spending logged for this month.</Text>
        ) : (
          a.categories.map(c => (
            <View
              key={c.categoryId}
              accessible
              accessibilityLabel={`${categoryLabel(c.categoryId)}, ${
                c.net > 0 ? inr(c.net) : 'net refund'
              }, ${categoryCaption(c)}`}
              testID={`category-${c.categoryId}`}
              style={{ paddingVertical: spacing.sm, gap: spacing.xs }}
            >
              <View style={row}>
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: categoryColor(c.categoryId) },
                  ]}
                />
                <Text style={styles.flex}>{categoryLabel(c.categoryId)}</Text>
                <Text tabular tone={c.net > 0 ? 'text' : 'positive'}>
                  {c.net > 0 ? inr(c.net) : 'Refunded'}
                </Text>
              </View>
              {/* A net refund gets an empty track, never a negative bar. */}
              <HorizontalBar
                fraction={c.fraction}
                color={categoryColor(c.categoryId)}
                testID={`category-bar-${c.categoryId}`}
              />
              <Text variant="caption" tone="textMuted">
                {categoryCaption(c)}
              </Text>
            </View>
          ))
        )}
      </Card>

      <SectionHeader title="Day by day" />
      <Card style={{ gap: spacing.sm }} testID="daily-strip">
        <BarChart
          compact
          showLabels={false}
          height={80}
          data={a.daily.map(d => ({
            key: String(d.day),
            label: String(d.day),
            value: d.net,
            highlight: a.highestDay?.day === d.day,
            muted: d.future,
          }))}
          accessibilityLabel={dailySummary}
          testID="daily-chart"
        />
        <View
          style={row}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Text variant="caption" tone="textMuted" style={styles.flex}>
            {dayName(1)}
          </Text>
          <Text variant="caption" tone="textMuted">
            {dayName(a.daily.length)}
          </Text>
        </View>
        <Text variant="label">{highestText}</Text>
        <Text variant="caption" tone="textMuted">
          Spent on {spendDays} of {a.throughDay} days
          {a.spent > 0 ? ` · average ${inr(dailyAverage)} a day` : ''}
        </Text>
      </Card>

      <SectionHeader title="Last 6 months" />
      <Card style={{ gap: spacing.md }} testID="trend">
        <BarChart
          data={a.trend.map(t => ({
            key: t.month,
            label: monthAbbr(t.month),
            value: t.spent,
            highlight: t.month === month,
          }))}
          accessibilityLabel={trendSummary}
          testID="trend-chart"
        />
        {/* Text equivalent of the chart, and the only place income shows. */}
        {a.trend.map(t => (
          <View
            key={t.month}
            accessible
            accessibilityLabel={`${monthName(t.month)}${
              t.month === current ? ' so far' : ''
            }: spent ${net(t.spent)}${
              t.income > 0 ? `, income ${inr(t.income)}` : ''
            }`}
            style={row}
          >
            <Text
              variant="label"
              tone={t.month === month ? 'accent' : 'text'}
              style={styles.flex}
            >
              {monthName(t.month)}
              {t.month === current ? ' (so far)' : ''}
            </Text>
            {trendHasIncome && t.income > 0 ? (
              <Text variant="caption" tabular tone="positive">
                +{inr(t.income)}
              </Text>
            ) : null}
            <Text variant="label" tabular>
              {net(t.spent)}
            </Text>
          </View>
        ))}
        <Text variant="caption" tone="textMuted">
          Spent each month, net of refunds
          {trendHasIncome ? '; income in green with a +' : ''}.
        </Text>
      </Card>
    </Screen>
  );
}

export function MonthlySummaryScreen({
  route,
}: RootStackScreenProps<'MonthlySummary'>) {
  const { colors, spacing } = useAppTheme();
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    repository
      .getDashboardData()
      .then(data => setTransactions(data.transactions))
      .catch(() => setFailed(true));
  }, []);
  useFocusEffect(load);
  if (!transactions) {
    return (
      <View
        style={[
          styles.loading,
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
              Couldn't load your summary
            </Text>
            <Button
              label="Try again"
              variant="secondary"
              onPress={load}
              testID="summary-retry"
            />
          </>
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
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  top: { alignItems: 'flex-start' },
  flex: { flex: 1 },
  centerText: { textAlign: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  step: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  disabled: { opacity: 0.4 },
});
