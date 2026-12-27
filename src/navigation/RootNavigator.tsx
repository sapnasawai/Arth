import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  StackActions,
  createNavigationContainerRef,
  type Theme as NavigationTheme,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useMemo } from 'react';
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
import { MainTabs } from './MainTabs';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

/**
 * Closes every screen above the tabs. Used when the app locks: on iOS, native
 * modal screens are presented above the whole React tree and would otherwise
 * stay visible and usable over the lock screen.
 */
export function closeScreensAboveTabs(): void {
  if (navigationRef.isReady() && navigationRef.canGoBack()) {
    navigationRef.dispatch(StackActions.popToTop());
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
  const theme = useAppTheme();
  const navigationTheme = useMemo(() => toNavigationTheme(theme), [theme]);

  return (
    <NavigationContainer ref={navigationRef} theme={navigationTheme}>
      <Stack.Navigator>
        <Stack.Screen
          name="MainTabs"
          component={MainTabs}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="AddExpense"
          component={AddExpenseScreen}
          // A modal slides up over the tabs; swiping down or saving closes it.
          options={{ presentation: 'modal', title: 'Add spend' }}
        />
        <Stack.Screen
          name="EditExpense"
          component={EditExpenseScreen}
          options={{ presentation: 'modal', title: 'Edit spend' }}
        />
        <Stack.Screen
          name="CaptureSetup"
          component={CaptureSetupScreen}
          options={{ presentation: 'modal', title: 'Automatic capture' }}
        />
        <Stack.Screen
          name="ReviewCaptures"
          component={ReviewCapturesScreen}
          options={{ title: 'Review payments' }}
        />
        <Stack.Screen
          name="EditBudget"
          component={EditBudgetScreen}
          options={{ presentation: 'modal', title: 'Budget' }}
        />
        <Stack.Screen
          name="Bills"
          component={BillsScreen}
          options={{ title: 'Bills' }}
        />
        <Stack.Screen
          name="EditBill"
          component={EditBillScreen}
          options={{ presentation: 'modal', title: 'Bill' }}
        />
        <Stack.Screen
          name="MarkBillPaid"
          component={MarkBillPaidScreen}
          options={{ presentation: 'modal', title: 'Mark paid' }}
        />
        <Stack.Screen
          name="Accounts"
          component={AccountsScreen}
          options={{ title: 'Accounts' }}
        />
        <Stack.Screen
          name="EditAccount"
          component={EditAccountScreen}
          options={{ presentation: 'modal', title: 'Account' }}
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
          options={{ presentation: 'modal', title: 'Move money' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
