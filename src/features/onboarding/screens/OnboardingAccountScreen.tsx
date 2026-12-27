import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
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
  const [added, setAdded] = useState(0);
  // Back from the budget step returns here: show what was done rather than a
  // blank form, so it isn't easy to add the same account twice by accident.
  const [adding, setAdding] = useState(true);

  if (!adding) {
    return (
      <Screen testID="onboarding-account-added">
        <Text variant="title" accessibilityRole="header">
          {added === 1 ? 'Account added' : `${added} accounts added`}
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
          {added === 0 ? 'Add your first account' : 'Add another account'}
        </Text>
        <Text tone="textMuted">
          Where your money is: a bank account, cash, a wallet or a credit card.
          Give it a nickname and today's balance.
        </Text>
      </View>
      <View style={styles.flex}>
        <EditAccountView
          // A fresh form each time "Add another account" is chosen.
          key={added}
          repository={repository}
          onDone={() => {
            setAdded(n => n + 1);
            setAdding(false);
            // First account: move straight on, so the happy path is one tap.
            if (added === 0) {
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
});
