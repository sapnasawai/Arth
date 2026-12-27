import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { BudgetsScreen } from '../features/budgets/screens/BudgetsScreen';
import { DashboardScreen } from '../features/dashboard/screens/DashboardScreen';
import { SettingsScreen } from '../features/settings/screens/SettingsScreen';
import { TransactionsScreen } from '../features/transactions/screens/TransactionsScreen';
import { PocketTabBar } from './PocketTabBar';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

const TAB_ORDER: (keyof MainTabParamList)[] = [
  'Home',
  'Transactions',
  'Budgets',
  'Settings',
];

// Our own tab bar (icons + a raised Add button in the centre), so logging a
// spend is one tap away on every tab.
const renderTabBar = (props: Parameters<typeof PocketTabBar>[0]) => (
  <PocketTabBar {...props} />
);

export function MainTabs() {
  return (
    <Tab.Navigator
      tabBar={renderTabBar}
      screenOptions={({ route }) => ({
        // The Add button sits between the tabs, so say the tab position
        // explicitly: "Home, tab, 1 of 4" (it isn't one of the tabs).
        tabBarAccessibilityLabel: `${route.name}, tab, ${
          TAB_ORDER.indexOf(route.name) + 1
        } of ${TAB_ORDER.length}`,
        tabBarButtonTestID: `tab-${route.name}`,
      })}
    >
      <Tab.Screen name="Home" component={DashboardScreen} />
      <Tab.Screen name="Transactions" component={TransactionsScreen} />
      <Tab.Screen name="Budgets" component={BudgetsScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}
