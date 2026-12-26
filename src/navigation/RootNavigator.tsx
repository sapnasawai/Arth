import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  type Theme as NavigationTheme,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useMemo } from 'react';
import { useAppTheme, type Theme } from '../ui';
import {
  AddExpenseScreen,
  EditExpenseScreen,
} from '../features/transactions/screens/AddExpenseScreen';
import { AccountsScreen } from '../features/accounts/screens/AccountsScreen';
import { EditAccountScreen } from '../features/accounts/screens/EditAccountScreen';
import { MainTabs } from './MainTabs';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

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
    <NavigationContainer theme={navigationTheme}>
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
          name="Accounts"
          component={AccountsScreen}
          options={{ title: 'Accounts' }}
        />
        <Stack.Screen
          name="EditAccount"
          component={EditAccountScreen}
          options={{ presentation: 'modal', title: 'Account' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
