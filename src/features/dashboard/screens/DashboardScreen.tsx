import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import type { MainTabScreenProps } from '../../../navigation/types';
import { Button, Screen, Text, useAppTheme } from '../../../ui';
import type { DashboardRepository } from '../api/DashboardRepository';
import { getAppDatabase } from '../../../data/db/appDatabase';
import { createLocalDashboardRepository } from '../../../data/repositories/localDashboardRepository';
import { CaptureReviewPrompt } from '../components/CaptureReviewPrompt';
import {
  captureRepository,
  onCapturesChanged,
} from '../../capture/captureService';
import { BillsHeldBack } from '../components/BillsHeldBack';
import { MonthTiles } from '../components/MonthTiles';
import { PocketCard } from '../components/PocketCard';
import { RecentTransactionsCard } from '../components/RecentTransactionsCard';
import { InsightsCard } from '../../insights/components/InsightsCard';
import { useDashboard } from '../hooks/useDashboard';
import { homeDateTitle } from '../model/buildDashboardModel';
import { usePreferences } from '../../settings/hooks/usePreferences';

// Created once at module level so the hook's dependencies stay stable.
const localRepository = createLocalDashboardRepository(getAppDatabase);

interface DashboardViewProps {
  repository: DashboardRepository;
  getNow?: () => string;
  onSeeAllTransactions: () => void;
  onSetBudget?: () => void;
  onOpenAccounts?: () => void;
  /** "Pay card bill" from the card-due figure. */
  onPayCardBill?: () => void;
  /** No accounts yet: Home's balance card offers to add one. */
  onAddAccount?: () => void;
  onOpenSummary?: (hidden: boolean) => void;
  /** The bills-held-back line opens Bills. */
  onOpenBills?: () => void;
  /** Opens the editor for a spend or income (refunds have no editor yet, F5). */
  onEditTransaction?: (transactionId: string) => void;
  /** Bump to re-read data quietly (e.g. after returning from Add spend). */
  refreshKey?: number;
  /** Captured payments waiting for review (ADR 0006); 0 hides the prompt. */
  pendingCaptures?: number;
  onReviewCaptures?: () => void;
  /** Settings → "Hide amounts on Home": start with amounts masked. */
  hideAmountsByDefault?: boolean;
}

/** The dashboard without navigation wiring, so tests can render it directly. */
export function DashboardView({
  repository,
  getNow,
  onSeeAllTransactions,
  onSetBudget = () => {},
  onOpenAccounts,
  onPayCardBill,
  onAddAccount,
  onOpenSummary = () => {},
  onOpenBills,
  onEditTransaction,
  refreshKey = 0,
  pendingCaptures = 0,
  onReviewCaptures,
  hideAmountsByDefault = false,
}: DashboardViewProps) {
  const { state, reload, refresh } = useDashboard(repository, getNow);
  useEffect(() => {
    if (refreshKey > 0) {
      refresh();
    }
  }, [refreshKey, refresh]);
  const [hidden, setHidden] = useState(hideAmountsByDefault);
  // Changing the preference in Settings applies to Home straight away.
  const [defaultSeen, setDefaultSeen] = useState(hideAmountsByDefault);
  if (defaultSeen !== hideAmountsByDefault) {
    setDefaultSeen(hideAmountsByDefault);
    setHidden(hideAmountsByDefault);
  }
  // With the preference on, leaving the app masks Home again, so amounts
  // aren't showing when it's next opened or unlocked (Home stays mounted
  // behind the lock). Only ever hides; never reveals.
  useEffect(() => {
    if (!hideAmountsByDefault) {
      return;
    }
    const subscription = AppState.addEventListener('change', next => {
      if (next === 'background') {
        setHidden(true);
      }
    });
    return () => subscription.remove();
  }, [hideAmountsByDefault]);
  const { colors, radii, spacing } = useAppTheme();

  if (state.status === 'loading') {
    return (
      <View
        testID="dashboard-loading"
        style={[styles.center, { backgroundColor: colors.background }]}
      >
        <ActivityIndicator
          color={colors.accent}
          accessibilityLabel="Loading dashboard"
        />
      </View>
    );
  }

  if (state.status === 'error') {
    return (
      <View
        testID="dashboard-error"
        style={[
          styles.center,
          { backgroundColor: colors.background, gap: spacing.md },
        ]}
      >
        <Text variant="heading" style={styles.centred}>
          Couldn't load your dashboard
        </Text>
        <Text tone="textMuted" style={styles.centred}>
          Your data is still on this phone. Try loading it again.
        </Text>
        <Button label="Try again" onPress={reload} testID="dashboard-retry" />
      </View>
    );
  }

  const { model, now } = state;
  return (
    <Screen
      testID="dashboard-ready"
      // Clear the tab bar's raised Add button when scrolled to the end.
      contentContainerStyle={{ paddingBottom: spacing.xxl }}
    >
      <View style={[styles.header, { gap: spacing.md }]}>
        {/* The date fills the row and the toggle may shrink, rather than
            both shrink-wrapping: on Android a label sized exactly to its text
            can lose its last word (see SectionHeader). */}
        <Text
          variant="title"
          accessibilityRole="header"
          style={styles.title}
          testID="home-date"
        >
          {homeDateTitle(now)}
        </Text>
        <Pressable
          onPress={() => setHidden(h => !h)}
          accessibilityRole="switch"
          accessibilityState={{ checked: hidden }}
          accessibilityLabel="Hide amounts"
          testID="toggle-amounts"
          style={({ pressed }) => [
            styles.pill,
            {
              backgroundColor: colors.surfaceMuted,
              borderRadius: radii.pill,
              paddingHorizontal: spacing.lg,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <Text variant="label" tone="accent" style={styles.pillLabel}>
            {hidden ? 'Show amounts' : 'Hide amounts'}
          </Text>
        </Pressable>
      </View>
      {pendingCaptures > 0 && onReviewCaptures ? (
        <CaptureReviewPrompt
          count={pendingCaptures}
          onPress={onReviewCaptures}
        />
      ) : null}
      <PocketCard
        pocket={model.pocket}
        hidden={hidden}
        onSetBudget={onSetBudget}
      />
      <MonthTiles
        spentThisMonth={model.thisMonth.expenses}
        monthlyBudget={model.monthlyBudget}
        balances={model.balances}
        accountCount={model.accountCount}
        hidden={hidden}
        onOpenAccounts={onOpenAccounts}
        onPayCardBill={onPayCardBill}
        onAddAccount={onAddAccount}
      />
      <BillsHeldBack
        count={model.upcomingBills.length}
        total={model.upcomingBillsTotal}
        overdue={model.overdueBills}
        hidden={hidden}
        onOpenBills={onOpenBills}
      />
      <View style={{ gap: spacing.xs }}>
        <InsightsCard
          insights={model.insights}
          hidden={hidden}
          onOpenSummary={() => onOpenSummary(hidden)}
        />
        {/* Charts and the category breakdown live in the monthly summary,
            keeping Home on today. */}
        <Pressable
          onPress={() => onOpenSummary(hidden)}
          accessibilityRole="button"
          accessibilityLabel="See analytics: spending by category and month"
          testID="see-analytics"
          style={[styles.link, { paddingHorizontal: spacing.xs }]}
        >
          <Text variant="label" tone="accent">
            See analytics ›
          </Text>
        </Pressable>
      </View>
      <RecentTransactionsCard
        transactions={model.recent}
        hidden={hidden}
        onSeeAll={onSeeAllTransactions}
        onEditTransaction={onEditTransaction}
        now={now}
      />
    </Screen>
  );
}

export function DashboardScreen({ navigation }: MainTabScreenProps<'Home'>) {
  // Refresh each time Home regains focus, except the first (the hook already
  // loads on mount) — so a spend added in the modal shows up immediately.
  const [refreshKey, setRefreshKey] = useState(0);
  const [pendingCaptures, setPendingCaptures] = useState(0);
  const focusedBefore = useRef(false);
  const { preferences } = usePreferences();
  const countCaptures = useCallback(() => {
    captureRepository
      .countPending()
      .then(setPendingCaptures)
      .catch(() => setPendingCaptures(0));
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) {
        setRefreshKey(k => k + 1);
      }
      focusedBefore.current = true;
      countCaptures();
    }, [countCaptures]),
  );
  // A confirmed capture changes the totals too, so refresh both.
  useEffect(
    () =>
      onCapturesChanged(() => {
        countCaptures();
        setRefreshKey(k => k + 1);
      }),
    [countCaptures],
  );

  return (
    <DashboardView
      repository={localRepository}
      onSeeAllTransactions={() => navigation.navigate('Transactions')}
      onSetBudget={() => navigation.navigate('Budgets')}
      onOpenAccounts={() => navigation.navigate('Accounts')}
      onPayCardBill={() => navigation.navigate('Transfer', { payCard: true })}
      onAddAccount={() => navigation.navigate('EditAccount', {})}
      onOpenSummary={hidden =>
        navigation.navigate('MonthlySummary', { hidden })
      }
      onOpenBills={() => navigation.navigate('Bills')}
      refreshKey={refreshKey}
      pendingCaptures={pendingCaptures}
      onReviewCaptures={() => navigation.navigate('ReviewCaptures')}
      // Same editor route as the Transactions list; it picks the form by kind.
      onEditTransaction={transactionId =>
        navigation.navigate('EditExpense', { transactionId })
      }
      hideAmountsByDefault={preferences.hideAmounts}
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { flex: 1 },
  centred: { textAlign: 'center' },
  pill: {
    flexShrink: 1,
    maxWidth: '50%',
    minHeight: 44,
    justifyContent: 'center',
  },
  pillLabel: { textAlign: 'center' },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
