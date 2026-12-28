import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { CategoryRule } from '../../../core/categoryRules';
import { formatInr } from '../../../core/money';
import type { CategoryId } from '../../../core/types';
import type { CategoryRuleRepository } from '../../../data/repositories/categoryRuleRepository';
import type {
  CaptureRepository,
  PendingCapture,
} from '../../../data/repositories/captureRepository';
import type {
  QuickAddDefaults,
  TransactionRepository,
} from '../../../data/repositories/transactionRepository';
import type { RootStackScreenProps } from '../../../navigation/types';
import {
  Button,
  Screen,
  Text,
  announce,
  categoryLabel,
  useAnnounce,
  useAppTheme,
} from '../../../ui';
import {
  captureRepository,
  captureTransactions,
  drainNow,
  notifyCapturesChanged,
  onCapturesChanged,
} from '../captureService';
import { categoryRuleRepository } from '../../categories/categoryRulesService';
import { useRefocusKey } from '../../categories/hooks/useRefocusKey';
import { NeedsAccountPrompt } from '../../onboarding/components/NeedsAccountPrompt';
import { CaptureCard } from '../components/CaptureCard';

interface ReviewCapturesViewProps {
  captures: Pick<CaptureRepository, 'listPending' | 'confirm' | 'dismiss'>;
  transactions: Pick<TransactionRepository, 'getQuickAddDefaults'>;
  /** Category rules: suggest from them and offer "Always use …". Omit to turn off. */
  rules?: Pick<CategoryRuleRepository, 'listRules' | 'upsertRule'>;
  /** Bump to reload (new arrivals). */
  refreshKey?: number;
  /** Called after a confirm or dismiss changed the pending list. */
  onChanged?: () => void;
  /** Shown when there are no accounts yet: a payment needs one to be added. */
  onAddAccount?: () => void;
}

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | {
      status: 'ready';
      pending: PendingCapture[];
      defaults: QuickAddDefaults;
      ruleList: CategoryRule[] | null;
    };

/**
 * Captured payments waiting for a one-tap confirm (ADR 0006, decision O11).
 * None of them count in any total until confirmed.
 */
export function ReviewCapturesView({
  captures,
  transactions,
  rules,
  refreshKey = 0,
  onChanged,
  onAddAccount,
}: ReviewCapturesViewProps) {
  const { colors, spacing } = useAppTheme();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const [pending, defaults, ruleList] = await Promise.all([
        captures.listPending(),
        transactions.getQuickAddDefaults(),
        // Rules are a convenience: if they can't load, review still works.
        rules ? rules.listRules().catch(() => null) : null,
      ]);
      setState({ status: 'ready', pending, defaults, ruleList });
    } catch {
      setState({ status: 'error' });
    }
  }, [captures, transactions, rules]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const saveError = failed ? "Couldn't save. Please try again." : null;
  useAnnounce(saveError);

  /** `done`: spoken once the card has gone, so it doesn't vanish silently. */
  async function act(id: string, action: () => Promise<void>, done: string) {
    setBusyId(id);
    setFailed(false);
    try {
      await action();
      announce(done);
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
      <View
        style={[
          styles.center,
          { backgroundColor: colors.background, padding: spacing.xl },
        ]}
      >
        <ActivityIndicator color={colors.accent} accessibilityLabel="Loading" />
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
            padding: spacing.xl,
            gap: spacing.md,
          },
        ]}
      >
        <Text variant="heading" accessibilityRole="header">
          Couldn't load captured payments
        </Text>
        <Button
          label="Try again"
          variant="secondary"
          onPress={() => {
            setState({ status: 'loading' });
            load();
          }}
          testID="review-retry"
        />
      </View>
    );
  }

  const { pending, defaults, ruleList } = state;
  return (
    <Screen testID="review-captures">
      {pending.length === 0 ? (
        <View style={{ gap: spacing.sm }} testID="review-empty">
          <Text variant="heading" accessibilityRole="header">
            All caught up
          </Text>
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
      {pending.length > 0 && defaults.accounts.length === 0 ? (
        // Confirm stays disabled on each card (no account to pay from);
        // "Not a spend" still works.
        <NeedsAccountPrompt
          subject="Every payment you add"
          onAddAccount={onAddAccount}
          testID="review-needs-account"
        />
      ) : null}
      {failed ? (
        <Text tone="negative" accessibilityLiveRegion="polite">
          {saveError}
        </Text>
      ) : null}
      {pending.map(capture => (
        <CaptureCard
          key={capture.id}
          capture={capture}
          accounts={defaults.accounts}
          defaultCategory={defaults.categoryId ?? 'food'}
          defaultAccountId={defaults.accountId}
          rules={ruleList}
          busy={busyId !== null}
          onConfirm={(
            categoryId: CategoryId,
            accountId: string,
            learn: boolean,
          ) =>
            act(
              capture.id,
              async () => {
                // Rule, then confirm, as on Add spend: a failed rule saves
                // nothing; a failed confirm leaves the rule the user asked for.
                if (learn && rules && capture.payee) {
                  await rules.upsertRule(capture.payee, categoryId);
                }
                await captures.confirm(capture.id, {
                  categoryId,
                  accountId,
                  // The payee as written, or the category when there's none.
                  merchant: capture.payee ?? categoryLabel(categoryId),
                });
              },
              `Added ${formatInr(capture.amount, {
                showPaise: capture.amount % 100 !== 0,
              })}`,
            )
          }
          onDismiss={() =>
            act(capture.id, () => captures.dismiss(capture.id), 'Dismissed')
          }
        />
      ))}
    </Screen>
  );
}

export function ReviewCapturesScreen({
  navigation,
}: RootStackScreenProps<'ReviewCaptures'>) {
  const [refreshKey, setRefreshKey] = useState(0);
  // Reload on return, e.g. from adding the first account.
  const refocusKey = useRefocusKey();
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
      rules={categoryRuleRepository}
      refreshKey={refreshKey + refocusKey}
      onChanged={notifyCapturesChanged}
      onAddAccount={() => navigation.navigate('EditAccount', {})}
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
