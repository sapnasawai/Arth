import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { CategoryId } from '../../../core/types';
import type {
  CaptureRepository,
  PendingCapture,
} from '../../../data/repositories/captureRepository';
import type {
  QuickAddDefaults,
  TransactionRepository,
} from '../../../data/repositories/transactionRepository';
import type { RootStackScreenProps } from '../../../navigation/types';
import { Screen, Text, categoryLabel, useAppTheme } from '../../../ui';
import {
  captureRepository,
  captureTransactions,
  drainNow,
  notifyCapturesChanged,
  onCapturesChanged,
} from '../captureService';
import { CaptureCard } from '../components/CaptureCard';

interface ReviewCapturesViewProps {
  captures: Pick<CaptureRepository, 'listPending' | 'confirm' | 'dismiss'>;
  transactions: Pick<TransactionRepository, 'getQuickAddDefaults'>;
  /** Bump to reload (new arrivals). */
  refreshKey?: number;
  /** Called after a confirm or dismiss changed the pending list. */
  onChanged?: () => void;
}

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; pending: PendingCapture[]; defaults: QuickAddDefaults };

/**
 * Captured payments waiting for a one-tap confirm (ADR 0006, decision O11).
 * None of them count in any total until confirmed.
 */
export function ReviewCapturesView({
  captures,
  transactions,
  refreshKey = 0,
  onChanged,
}: ReviewCapturesViewProps) {
  const { colors, spacing } = useAppTheme();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const [pending, defaults] = await Promise.all([
        captures.listPending(),
        transactions.getQuickAddDefaults(),
      ]);
      setState({ status: 'ready', pending, defaults });
    } catch {
      setState({ status: 'error' });
    }
  }, [captures, transactions]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function act(id: string, action: () => Promise<void>) {
    setBusyId(id);
    setFailed(false);
    try {
      await action();
      onChanged?.();
      await load();
    } catch {
      // Not logged: errors could carry amounts or payee text.
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  }

  if (state.status === 'loading') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} accessibilityLabel="Loading" />
      </View>
    );
  }
  if (state.status === 'error') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text variant="heading">Couldn't load captured payments</Text>
      </View>
    );
  }

  const { pending, defaults } = state;
  return (
    <Screen testID="review-captures">
      {pending.length === 0 ? (
        <View style={{ gap: spacing.sm }} testID="review-empty">
          <Text variant="heading">All caught up</Text>
          <Text tone="textMuted">
            New UPI payments will appear here for you to confirm.
          </Text>
        </View>
      ) : (
        <Text tone="textMuted">
          {pending.length === 1
            ? '1 payment to review.'
            : `${pending.length} payments to review.`}{' '}
          They don't count in your spending until you add them.
        </Text>
      )}
      {failed ? (
        <Text tone="negative" accessibilityLiveRegion="polite">
          Couldn't save. Please try again.
        </Text>
      ) : null}
      {pending.map(capture => (
        <CaptureCard
          key={capture.id}
          capture={capture}
          accounts={defaults.accounts}
          defaultCategory={defaults.categoryId ?? 'food'}
          defaultAccountId={defaults.accountId}
          busy={busyId !== null}
          onConfirm={(categoryId: CategoryId, accountId: string) =>
            act(capture.id, () =>
              captures.confirm(capture.id, {
                categoryId,
                accountId,
                // The payee as written, or the category when there's none.
                merchant: capture.payee ?? categoryLabel(categoryId),
              }),
            )
          }
          onDismiss={() => act(capture.id, () => captures.dismiss(capture.id))}
        />
      ))}
    </Screen>
  );
}

export function ReviewCapturesScreen(
  _props: RootStackScreenProps<'ReviewCaptures'>,
) {
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => onCapturesChanged(() => setRefreshKey(k => k + 1)), []);
  // Pick up anything queued since the app came to the foreground.
  useFocusEffect(
    useCallback(() => {
      drainNow();
    }, []),
  );
  return (
    <ReviewCapturesView
      captures={captureRepository}
      transactions={captureTransactions}
      refreshKey={refreshKey}
      onChanged={notifyCapturesChanged}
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
});
