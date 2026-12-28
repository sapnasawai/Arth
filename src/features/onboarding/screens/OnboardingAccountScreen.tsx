import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { AccountRepository } from '../../../data/repositories/accountRepository';
import type { RootStackScreenProps } from '../../../navigation/types';
import { Button, Screen, Text, useAppTheme } from '../../../ui';
import { accountRepository } from '../../accounts/accountsService';
import { EditAccountView } from '../../accounts/screens/EditAccountScreen';

interface OnboardingAccountViewProps {
  repository: AccountRepository;
  onContinue: () => void;
}

/**
 * Step 1: the first account, using the same form (and validation) as
 * Settings → Accounts. Every spend is paid from an account, so this step
 * isn't skippable.
 */
export function OnboardingAccountView({
  repository,
  onContinue,
}: OnboardingAccountViewProps) {
  const { colors, spacing } = useAppTheme();
  // How many accounts exist, read from storage, so that coming back to this
  // step any way at all (Back, Android back to Welcome and "Get started"
  // again, a relock) shows what was done instead of a blank form that would
  // invite adding the same account twice. `undefined` while reading.
  const [count, setCount] = useState<number | undefined>(undefined);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let current = true;
    repository
      .listAccounts()
      .then(list => {
        if (current) {
          setCount(list.length);
          setAdding(list.length === 0);
        }
      })
      .catch(() => {
        // Can't tell: offer the form; the repository still validates.
        if (current) {
          setCount(0);
          setAdding(true);
        }
      });
    return () => {
      current = false;
    };
  }, [repository]);

  if (count === undefined) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} accessibilityLabel="Loading" />
      </View>
    );
  }

  if (!adding) {
    return (
      <Screen testID="onboarding-account-added">
        <Text variant="title" accessibilityRole="header">
          {count === 1 ? 'Account added' : `${count} accounts added`}
        </Text>
        <Text tone="textMuted">
          You can add more, rename them or correct a balance any time in
          Settings → Accounts.
        </Text>
        <View style={{ gap: spacing.sm }}>
          <Button
            label="Continue"
            onPress={onContinue}
            testID="onboarding-account-continue"
          />
          <Button
            label="Add another account"
            variant="secondary"
            onPress={() => setAdding(true)}
            testID="onboarding-account-another"
          />
        </View>
      </Screen>
    );
  }

  return (
    <View
      style={[styles.flex, { backgroundColor: colors.background }]}
      testID="onboarding-account"
    >
      <View
        style={{
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.lg,
          gap: spacing.xs,
        }}
      >
        <Text variant="heading" accessibilityRole="header">
          {count === 0 ? 'Add your first account' : 'Add another account'}
        </Text>
        <Text tone="textMuted">
          Where your money is: a bank account, cash, a wallet or a credit card.
          Give it a nickname and today's balance.
        </Text>
      </View>
      <View style={styles.flex}>
        <EditAccountView
          // A fresh form each time "Add another account" is chosen.
          key={count}
          repository={repository}
          onDone={() => {
            setCount(count + 1);
            setAdding(false);
            // First account: move straight on, so the happy path is one tap.
            if (count === 0) {
              onContinue();
            }
          }}
        />
      </View>
    </View>
  );
}

export function OnboardingAccountScreen({
  navigation,
}: RootStackScreenProps<'OnboardingAccount'>) {
  return (
    <OnboardingAccountView
      repository={accountRepository}
      onContinue={() => navigation.navigate('OnboardingBudget')}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
