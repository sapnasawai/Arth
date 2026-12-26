import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SectionList,
  StyleSheet,
  View,
} from 'react-native';
import { formatDayHeading } from '../../../core/dates';
import { formatInr } from '../../../core/money';
import {
  NO_FILTER,
  filterTransactions,
  filterableMonths,
  isFiltered,
  spendCategoriesIn,
  type TransactionFilter,
} from '../../../core/transactionFilters';
import {
  groupByDay,
  searchTransactions,
} from '../../../core/transactionsByDay';
import type { Transaction } from '../../../core/types';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAppDatabase } from '../../../data/db/appDatabase';
import {
  createTransactionRepository,
  type TransactionRepository,
} from '../../../data/repositories/transactionRepository';
import type { MainTabScreenProps } from '../../../navigation/types';
import { AmountText, Button, Text, TextField, useAppTheme } from '../../../ui';
import { TransactionFilters } from '../components/TransactionFilters';
import { TransactionRow } from '../components/TransactionRow';
import { useTransactions } from '../hooks/useTransactions';

const localRepository = createTransactionRepository(getAppDatabase);
const systemNow = () => new Date().toISOString();

interface TransactionsViewProps {
  repository: TransactionRepository;
  getNow?: () => string;
  /** Bump to re-read quietly (e.g. after a spend was added). */
  refreshKey?: number;
  /** Called when the user taps a spend or income (refunds aren't editable). */
  onEditTransaction?: (transactionId: string) => void;
}

/** Every transaction, grouped by day with the day's total, plus search and filters. */
export function TransactionsView({
  repository,
  getNow = systemNow,
  refreshKey = 0,
  onEditTransaction,
}: TransactionsViewProps) {
  const { colors, spacing } = useAppTheme();
  const { state, reload, refresh } = useTransactions(repository);
  // A SectionList can't live inside <Screen>, so apply its side insets here
  // (keeps content clear of camera cutouts and landscape notches).
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TransactionFilter>(NO_FILTER);
  const showingIncome = filter.kind.kind === 'income';

  useEffect(() => {
    if (refreshKey > 0) {
      refresh();
    }
  }, [refreshKey, refresh]);

  const all = state.status === 'ready' ? state.transactions : null;
  // Read the clock once per load, not every render, so the memos below hold.
  const now = useMemo(() => (all ? getNow() : ''), [getNow, all]);
  const months = useMemo(
    () => (all ? filterableMonths(all, now) : []),
    [all, now],
  );
  const categories = useMemo(() => (all ? spendCategoriesIn(all) : []), [all]);

  const sections = useMemo(() => {
    if (!all) {
      return [];
    }
    const visible = searchTransactions(filterTransactions(all, filter), query);
    return groupByDay(visible).map(group => ({
      key: group.dayKey,
      title: formatDayHeading(group.dayKey, now),
      spent: group.spent,
      received: group.received,
      data: group.transactions,
    }));
  }, [all, filter, query, now]);

  if (state.status === 'loading') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator
          color={colors.accent}
          accessibilityLabel="Loading transactions"
        />
      </View>
    );
  }
  if (state.status === 'error') {
    return (
      <View
        style={[
          styles.center,
          { backgroundColor: colors.background, gap: spacing.md },
        ]}
      >
        <Text variant="heading">Couldn't load your transactions</Text>
        <Pressable onPress={reload} accessibilityRole="button">
          <Text variant="label" tone="accent">
            Try again
          </Text>
        </Pressable>
      </View>
    );
  }

  const noneAtAll = state.transactions.length === 0;
  const filtered = isFiltered(filter);
  const searched = query.trim() !== '';
  const noMatchText = searched
    ? `Nothing matches “${query.trim()}”${
        filtered ? ' with these filters' : ''
      }.`
    : 'Nothing matches these filters.';
  return (
    <View
      style={[
        styles.flex,
        {
          backgroundColor: colors.background,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
      testID="transactions-ready"
    >
      {!noneAtAll ? (
        <View
          style={{
            paddingTop: spacing.lg,
            paddingBottom: spacing.sm,
            gap: spacing.sm,
          }}
        >
          <View style={{ paddingHorizontal: spacing.lg }}>
            <TextField
              value={query}
              onChangeText={setQuery}
              placeholder="Search transactions"
              accessibilityLabel="Search transactions"
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="while-editing"
              testID="transactions-search"
            />
          </View>
          <TransactionFilters
            filter={filter}
            onChange={setFilter}
            months={months}
            categories={categories}
            nowIso={now}
          />
        </View>
      ) : null}
      <SectionList<Transaction, (typeof sections)[number]>
        sections={sections}
        keyExtractor={tx => tx.id}
        stickySectionHeadersEnabled
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingBottom: spacing.xl,
        }}
        renderSectionHeader={({ section }) => (
          <View
            style={[
              styles.sectionHeader,
              {
                backgroundColor: colors.background,
                paddingVertical: spacing.sm,
              },
            ]}
            accessible
            accessibilityRole="header"
            accessibilityLabel={
              showingIncome
                ? `${section.title}, received ${formatInr(section.received)}`
                : `${section.title}, spent ${formatInr(section.spent)}`
            }
          >
            {/* flex + one line: Android otherwise mis-measures and wraps "Thu, 26 Nov". */}
            <Text
              variant="label"
              tone="textMuted"
              numberOfLines={1}
              style={styles.sectionTitle}
            >
              {section.title}
            </Text>
            {/* Under the Income filter the day's spend is always ₹0; show what came in. */}
            {showingIncome ? (
              <AmountText
                paise={section.received}
                variant="label"
                tone="positive"
              />
            ) : (
              <AmountText
                paise={section.spent}
                variant="label"
                tone="textMuted"
              />
            )}
          </View>
        )}
        renderItem={({ item }) => (
          <TransactionRow
            transaction={item}
            showDate={false}
            onPress={
              item.kind !== 'refund' && onEditTransaction
                ? () => onEditTransaction(item.id)
                : undefined
            }
          />
        )}
        ListEmptyComponent={
          <View style={[styles.empty, { padding: spacing.xl }]}>
            <Text variant="heading">
              {noneAtAll ? 'No transactions yet' : 'No matches'}
            </Text>
            <Text tone="textMuted" style={styles.emptyText}>
              {noneAtAll
                ? 'Tap “+ Add” to log a spend or income — even ₹10 counts.'
                : noMatchText}
            </Text>
            {!noneAtAll && filtered ? (
              <Button
                label="Clear filters"
                variant="secondary"
                onPress={() => setFilter(NO_FILTER)}
                testID="clear-filters"
              />
            ) : null}
          </View>
        }
      />
    </View>
  );
}

export function TransactionsScreen({
  navigation,
}: MainTabScreenProps<'Transactions'>) {
  // Re-read whenever this tab regains focus (e.g. after adding a spend),
  // except the first time, when the hook is already loading.
  const [refreshKey, setRefreshKey] = useState(0);
  const focusedBefore = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) {
        setRefreshKey(k => k + 1);
      }
      focusedBefore.current = true;
    }, []),
  );
  return (
    <TransactionsView
      repository={localRepository}
      refreshKey={refreshKey}
      // One editor route serves spends and income; it picks the form by kind.
      onEditTransaction={transactionId =>
        navigation.navigate('EditExpense', { transactionId })
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  sectionTitle: { flex: 1 },
  empty: { alignItems: 'center', gap: 8 },
  emptyText: { textAlign: 'center' },
});
