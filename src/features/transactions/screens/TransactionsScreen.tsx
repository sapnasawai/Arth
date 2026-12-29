import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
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
  type ListEntry,
} from '../../../core/transactionsByDay';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAppDatabase } from '../../../data/db/appDatabase';
import {
  createTransactionRepository,
  type TransactionRepository,
} from '../../../data/repositories/transactionRepository';
import type { TransferRepository } from '../../../data/repositories/transferRepository';
import type { MainTabScreenProps } from '../../../navigation/types';
import {
  AmountText,
  Button,
  ListGroupItem,
  ListSeparator,
  Text,
  TextField,
  useAppTheme,
} from '../../../ui';
import { TransactionFilters } from '../components/TransactionFilters';
import { TransactionRow } from '../components/TransactionRow';
import { useTransactions } from '../hooks/useTransactions';
import { TransferRow } from '../../transfers/components/TransferRow';
import { transferRepository } from '../../transfers/transferService';

const localRepository = createTransactionRepository(getAppDatabase);
const systemNow = () => new Date().toISOString();

interface TransactionsViewProps {
  repository: TransactionRepository;
  getNow?: () => string;
  /** Bump to re-read quietly (e.g. after a spend was added). */
  refreshKey?: number;
  /** Called when the user taps a spend or income (refunds aren't editable). */
  onEditTransaction?: (transactionId: string) => void;
  /** Transfers to list alongside (shown under All only, never in day totals). */
  transfers?: Pick<TransferRepository, 'listTransfers'>;
  onEditTransfer?: (transferId: string) => void;
}

/** Every transaction, grouped by day with the day's total, plus search and filters. */
export function TransactionsView({
  repository,
  getNow = systemNow,
  refreshKey = 0,
  onEditTransaction,
  transfers,
  onEditTransfer,
}: TransactionsViewProps) {
  const { colors, spacing } = useAppTheme();
  const { state, reload, refresh } = useTransactions(repository, transfers);
  // A SectionList can't live inside <Screen>, so apply its side insets here
  // (keeps content clear of camera cutouts and landscape notches).
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TransactionFilter>(NO_FILTER);
  const kindShown = filter.kind.kind;

  useEffect(() => {
    if (refreshKey > 0) {
      refresh();
    }
  }, [refreshKey, refresh]);

  const all = useMemo<ListEntry[] | null>(
    () =>
      state.status === 'ready'
        ? [...state.transactions, ...state.transfers]
        : null,
    [state],
  );
  // Read the clock once per load, not every render, so the memos below hold.
  const now = useMemo(() => (all ? getNow() : ''), [getNow, all]);
  const months = useMemo(
    () => (all ? filterableMonths(all, now) : []),
    [all, now],
  );
  const categories = useMemo(() => (all ? spendCategoriesIn(all) : []), [all]);

  // A chosen category can vanish (its last spend deleted or moved); fall back
  // to all categories rather than leaving an invisible filter applied.
  const chosenCategory =
    filter.kind.kind === 'spends' ? filter.kind.categoryId : null;
  useEffect(() => {
    if (all && chosenCategory && !categories.includes(chosenCategory)) {
      setFilter(prev => ({
        ...prev,
        kind: { kind: 'spends', categoryId: null },
      }));
    }
  }, [all, categories, chosenCategory]);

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

  // Day header amounts: the day's net spend, plus what came in when income
  // is shown. A payday with no spending reads "+₹85,000", not "₹0 +₹85,000".
  type DayTotals = { spent: number; received: number };
  const headerShowsReceived = (d: DayTotals) =>
    kindShown !== 'spends' && d.received > 0;
  const headerShowsSpent = (d: DayTotals) =>
    kindShown === 'spends' ||
    (kindShown === 'all' && (d.spent !== 0 || d.received === 0));

  const noneAtAll =
    state.status === 'ready' &&
    state.transactions.length === 0 &&
    state.transfers.length === 0;
  // Search and filters scroll with the list, so at large text sizes they
  // don't pin half the screen. Passed as an element (not an inline component
  // type) so the search field is never remounted and keeps focus while typing.
  const listHeader = useMemo(
    () =>
      noneAtAll ? undefined : (
        <View
          style={{
            paddingTop: spacing.lg,
            paddingBottom: spacing.sm,
            gap: spacing.sm,
          }}
        >
          <View style={{ paddingHorizontal: spacing.lg }}>
            <View style={styles.searchRow}>
              <TextField
                value={query}
                onChangeText={setQuery}
                placeholder="Search transactions"
                accessibilityLabel="Search transactions"
                autoCorrect={false}
                returnKeyType="search"
                clearButtonMode="while-editing"
                testID="transactions-search"
                style={
                  Platform.OS === 'android' && query !== ''
                    ? styles.searchWithClear
                    : undefined
                }
              />
              {/* iOS draws its own clear button (clearButtonMode); Android has none. */}
              {Platform.OS === 'android' && query !== '' ? (
                <Pressable
                  onPress={() => setQuery('')}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  testID="clear-search"
                  style={styles.clearButton}
                >
                  <Text
                    tone="textMuted"
                    accessibilityElementsHidden
                    importantForAccessibility="no"
                  >
                    ✕
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
          <TransactionFilters
            filter={filter}
            onChange={setFilter}
            months={months}
            categories={categories}
            nowIso={now}
          />
        </View>
      ),
    [noneAtAll, spacing, query, filter, months, categories, now],
  );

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
          {
            backgroundColor: colors.background,
            gap: spacing.md,
            padding: spacing.lg,
          },
        ]}
      >
        <Text
          variant="heading"
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
        >
          Couldn't load your transactions
        </Text>
        <Button
          label="Try again"
          variant="secondary"
          onPress={reload}
          testID="retry-transactions"
        />
      </View>
    );
  }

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
      <SectionList<ListEntry, (typeof sections)[number]>
        sections={sections}
        // Transfers live in their own table; prefix so ids can never clash.
        keyExtractor={tx =>
          tx.kind === 'transfer' ? `transfer-${tx.id}` : tx.id
        }
        stickySectionHeadersEnabled
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingBottom: spacing.xl,
        }}
        ItemSeparatorComponent={ListSeparator}
        ListHeaderComponent={listHeader}
        renderSectionHeader={({ section }) => (
          // A quiet label above each day's group, aligned with the row text.
          <View
            style={[
              styles.sectionHeader,
              {
                backgroundColor: colors.background,
                paddingTop: spacing.lg,
                paddingBottom: spacing.sm,
                paddingHorizontal: spacing.lg,
              },
            ]}
            accessible
            accessibilityRole="header"
            accessibilityLabel={[
              section.title,
              ...(headerShowsSpent(section)
                ? [`spent ${formatInr(section.spent)}`]
                : []),
              ...(headerShowsReceived(section)
                ? [`received ${formatInr(section.received)}`]
                : []),
            ].join(', ')}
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
            <View style={[styles.headerAmounts, { gap: spacing.sm }]}>
              {headerShowsSpent(section) ? (
                <AmountText
                  paise={section.spent}
                  variant="label"
                  tone="textMuted"
                />
              ) : null}
              {headerShowsReceived(section) ? (
                <Text variant="label" tabular tone="positive">
                  +{formatInr(section.received)}
                </Text>
              ) : null}
            </View>
          </View>
        )}
        renderItem={({ item, index, section }) => (
          // Each day is one rounded group; SectionList renders rows singly,
          // so round the first and last of the day.
          <ListGroupItem
            first={index === 0}
            last={index === section.data.length - 1}
          >
            {item.kind === 'transfer' ? (
              <TransferRow
                transfer={item}
                showDate={false}
                onPress={
                  onEditTransfer ? () => onEditTransfer(item.id) : undefined
                }
              />
            ) : (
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
          </ListGroupItem>
        )}
        ListEmptyComponent={
          <View
            style={[styles.empty, { padding: spacing.xl, gap: spacing.sm }]}
          >
            <Text variant="heading" accessibilityRole="header">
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
      transfers={transferRepository}
      onEditTransfer={transferId =>
        navigation.navigate('Transfer', { transferId })
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  sectionTitle: { flex: 1 },
  headerAmounts: { flexDirection: 'row' },
  empty: { alignItems: 'center' },
  searchRow: { justifyContent: 'center' },
  searchWithClear: { paddingRight: 44 },
  clearButton: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: { textAlign: 'center' },
});
