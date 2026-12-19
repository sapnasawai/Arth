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
import { AmountText, Text, TextField, useAppTheme } from '../../../ui';
import { TransactionRow } from '../components/TransactionRow';
import { useTransactions } from '../hooks/useTransactions';

const localRepository = createTransactionRepository(getAppDatabase);
const systemNow = () => new Date().toISOString();

interface TransactionsViewProps {
  repository: TransactionRepository;
  getNow?: () => string;
  /** Bump to re-read quietly (e.g. after a spend was added). */
  refreshKey?: number;
  /** Called when the user taps a spend (expenses only are editable). */
  onEditExpense?: (transactionId: string) => void;
}

/** Every transaction, grouped by day with the day's total, plus search. */
export function TransactionsView({
  repository,
  getNow = systemNow,
  refreshKey = 0,
  onEditExpense,
}: TransactionsViewProps) {
  const { colors, spacing } = useAppTheme();
  const { state, reload, refresh } = useTransactions(repository);
  // A SectionList can't live inside <Screen>, so apply its side insets here
  // (keeps content clear of camera cutouts and landscape notches).
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (refreshKey > 0) {
      refresh();
    }
  }, [refreshKey, refresh]);

  const sections = useMemo(() => {
    if (state.status !== 'ready') {
      return [];
    }
    const now = getNow();
    return groupByDay(searchTransactions(state.transactions, query)).map(
      group => ({
        key: group.dayKey,
        title: formatDayHeading(group.dayKey, now),
        spent: group.spent,
        data: group.transactions,
      }),
    );
  }, [state, query, getNow]);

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
        <View style={{ padding: spacing.lg, paddingBottom: spacing.sm }}>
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
            accessibilityLabel={`${section.title}, spent ${formatInr(
              section.spent,
            )}`}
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
            <AmountText
              paise={section.spent}
              variant="label"
              tone="textMuted"
            />
          </View>
        )}
        renderItem={({ item }) => (
          <TransactionRow
            transaction={item}
            showDate={false}
            onPress={
              item.kind === 'expense' && onEditExpense
                ? () => onEditExpense(item.id)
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
                ? 'Tap “+ Add” to log your first spend — even ₹10 counts.'
                : `Nothing matches “${query.trim()}”.`}
            </Text>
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
      onEditExpense={transactionId =>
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
