import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  StackActions,
  createNavigationContainerRef,
  type Theme as NavigationTheme,
} from '@react-navigation/native';
import {
  createNativeStackNavigator,
  type NativeStackNavigationOptions,
} from '@react-navigation/native-stack';
import { useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useAppTheme, type Theme } from '../ui';
import {
  AddExpenseScreen,
  EditExpenseScreen,
} from '../features/transactions/screens/AddExpenseScreen';
import { CaptureSetupScreen } from '../features/capture/screens/CaptureSetupScreen';
import { ReviewCapturesScreen } from '../features/capture/screens/ReviewCapturesScreen';
import { BillsScreen } from '../features/bills/screens/BillsScreen';
import { EditBillScreen } from '../features/bills/screens/EditBillScreen';
import { MarkBillPaidScreen } from '../features/bills/screens/MarkBillPaidScreen';
import { EditBudgetScreen } from '../features/budgets/screens/EditBudgetScreen';
import { AccountsScreen } from '../features/accounts/screens/AccountsScreen';
import { EditAccountScreen } from '../features/accounts/screens/EditAccountScreen';
import { MonthlySummaryScreen } from '../features/insights/screens/MonthlySummaryScreen';
import { CategoryRulesScreen } from '../features/categories/screens/CategoryRulesScreen';
import { TransferScreen } from '../features/transfers/screens/TransferScreen';
import {
  OnboardingProvider,
  useOnboarding,
} from '../features/onboarding/OnboardingProvider';
import { onboardingRepository } from '../features/onboarding/onboardingService';
import { WelcomeScreen } from '../features/onboarding/screens/WelcomeScreen';
import { OnboardingAccountScreen } from '../features/onboarding/screens/OnboardingAccountScreen';
import { OnboardingBudgetScreen } from '../features/onboarding/screens/OnboardingBudgetScreen';
import { OnboardingCaptureScreen } from '../features/onboarding/screens/OnboardingCaptureScreen';
import { HeaderCancelButton } from './HeaderCancelButton';
import { screensToCloseOnLock } from './lockStack';
import { MainTabs } from './MainTabs';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * Options for a modal screen. On iOS a modal is a sheet with no back button,
 * so it gets a "Cancel" at the start of its header (Apple HIG). Android keeps
 * its header back arrow and the system back gesture.
 */
function modalOptions(
  title: string,
): (props: {
  navigation: { goBack: () => void };
}) => NativeStackNavigationOptions {
  return ({ navigation }) => ({
    presentation: 'modal',
    title,
    ...(Platform.OS === 'ios'
      ? {
          headerLeft: () => (
            <HeaderCancelButton onPress={() => navigation.goBack()} />
          ),
        }
      : null),
  });
}

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

/**
 * Closes every screen above the tabs (or above the current onboarding step).
 * Used when the app locks: on iOS, native modal screens are presented above
 * the whole React tree and would otherwise stay visible and usable over the
 * lock screen.
 */
export function closeScreensAboveTabs(): void {
  if (!navigationRef.isReady()) {
    return;
  }
  // Typed as always present, but undefined until a navigator has mounted.
  const routes = navigationRef.getRootState()?.routes ?? [];
  const count = screensToCloseOnLock(routes.map(route => route.name));
  if (count > 0) {
    navigationRef.dispatch(StackActions.pop(count));
  }
}

// Maps Arth tokens onto React Navigation's theme so headers and the tab bar
// use the same colours as our own components.
function toNavigationTheme({ dark, colors }: Theme): NavigationTheme {
  const base = dark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.negative,
    },
  };
}

export function RootNavigator() {
  return (
    <OnboardingProvider repository={onboardingRepository}>
      <RootStack />
    </OnboardingProvider>
  );
}

function RootStack() {
  const theme = useAppTheme();
  const navigationTheme = useMemo(() => toNavigationTheme(theme), [theme]);
  const { status } = useOnboarding();

  if (status === 'checking') {
    // Brief (one database read); avoids flashing Home before onboarding.
    return (
      <View
        testID="first-run-checking"
        style={[styles.fill, { backgroundColor: theme.colors.background }]}
      />
    );
  }

  return (
    <NavigationContainer ref={navigationRef} theme={navigationTheme}>
      <Stack.Navigator>
        {/* First run swaps the tabs for onboarding. Conditionally defined
            screens are React Navigation's pattern for this: when the set
            changes (finish, or "Delete all data"), it moves to the new set's
            first screen by itself, with no stale back history. */}
        {status === 'onboarding' ? (
          <Stack.Group>
            <Stack.Screen
              name="OnboardingWelcome"
              component={WelcomeScreen}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="OnboardingAccount"
              component={OnboardingAccountScreen}
              options={{ title: 'Your first account' }}
            />
            <Stack.Screen
              name="OnboardingBudget"
              component={OnboardingBudgetScreen}
              options={{ title: 'Monthly budget' }}
            />
            <Stack.Screen
              name="OnboardingCapture"
              component={OnboardingCaptureScreen}
              options={{ title: 'Automatic capture' }}
            />
          </Stack.Group>
        ) : (
          <Stack.Screen
            name="MainTabs"
            component={MainTabs}
            options={{ headerShown: false }}
          />
        )}
        <Stack.Screen
          name="AddExpense"
          component={AddExpenseScreen}
          // A modal slides up over the tabs; swiping down or saving closes it.
          options={modalOptions('Add spend')}
        />
        <Stack.Screen
          name="EditExpense"
          component={EditExpenseScreen}
          options={modalOptions('Edit spend')}
        />
        <Stack.Screen
          name="CaptureSetup"
          component={CaptureSetupScreen}
          options={modalOptions('Automatic capture')}
        />
        <Stack.Screen
          name="ReviewCaptures"
          component={ReviewCapturesScreen}
          options={{ title: 'Review payments' }}
        />
        <Stack.Screen
          name="EditBudget"
          component={EditBudgetScreen}
          options={modalOptions('Budget')}
        />
        <Stack.Screen
          name="Bills"
          component={BillsScreen}
          options={{ title: 'Bills' }}
        />
        <Stack.Screen
          name="EditBill"
          component={EditBillScreen}
          options={modalOptions('Bill')}
        />
        <Stack.Screen
          name="MarkBillPaid"
          component={MarkBillPaidScreen}
          options={modalOptions('Mark paid')}
        />
        <Stack.Screen
          name="Accounts"
          component={AccountsScreen}
          options={{ title: 'Accounts' }}
        />
        <Stack.Screen
          name="EditAccount"
          component={EditAccountScreen}
          options={modalOptions('Account')}
        />
        <Stack.Screen
          name="MonthlySummary"
          component={MonthlySummaryScreen}
          options={{ title: 'Monthly summary' }}
        />
        <Stack.Screen
          name="CategoryRules"
          component={CategoryRulesScreen}
          options={{ title: 'Category rules' }}
        />
        <Stack.Screen
          name="Transfer"
          component={TransferScreen}
          options={modalOptions('Move money')}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
