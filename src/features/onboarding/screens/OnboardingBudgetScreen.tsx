import { Pressable, StyleSheet, View } from 'react-native';
import type { BudgetRepository } from '../../../data/repositories/budgetRepository';
import type { RootStackScreenProps } from '../../../navigation/types';
import { Text, useAppTheme } from '../../../ui';
import { budgetRepository } from '../../budgets/screens/BudgetsScreen';
import { EditBudgetView } from '../../budgets/screens/EditBudgetScreen';
import { isCaptureSupported } from '../../capture/api/notificationCapture';
import { useOnboarding } from '../OnboardingProvider';

interface OnboardingBudgetViewProps {
  repository: Pick<
    BudgetRepository,
    'getBudgetData' | 'setMonthlyBudget' | 'setCategoryLimit'
  >;
  /** After saving, or skipping: either way, the next step. */
  onNext: () => void;
}

/**
 * Step 2 (optional): the overall monthly budget, using the same form as
 * Budgets. Without one, Home asks for it instead of showing safe-to-spend.
 */
export function OnboardingBudgetView({
  repository,
  onNext,
}: OnboardingBudgetViewProps) {
  const { colors, spacing } = useAppTheme();
  return (
    <View
      style={[styles.flex, { backgroundColor: colors.background }]}
      testID="onboarding-budget"
    >
      <View
        style={[
          styles.row,
          {
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.lg,
            gap: spacing.md,
          },
        ]}
      >
        <Text variant="caption" tone="textMuted" style={styles.flex}>
          Optional. You can set or change it any time in Budgets.
        </Text>
        <Pressable
          onPress={onNext}
          accessibilityRole="button"
          accessibilityLabel="Skip the budget for now"
          hitSlop={8}
          testID="onboarding-budget-skip"
        >
          <Text variant="label" tone="accent">
            Skip for now
          </Text>
        </Pressable>
      </View>
      <View style={styles.flex}>
        <EditBudgetView repository={repository} onDone={onNext} />
      </View>
    </View>
  );
}

export function OnboardingBudgetScreen({
  navigation,
}: RootStackScreenProps<'OnboardingBudget'>) {
  const { finish } = useOnboarding();
  return (
    <OnboardingBudgetView
      repository={budgetRepository}
      onNext={() =>
        // Automatic capture exists only on Android (ADR 0006).
        isCaptureSupported()
          ? navigation.navigate('OnboardingCapture')
          : finish()
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
});
