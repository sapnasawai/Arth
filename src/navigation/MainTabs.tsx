import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DashboardScreen } from '../features/dashboard/screens/DashboardScreen';
import { PlaceholderScreen } from './PlaceholderScreen';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

// Text-only tabs for now: icons need react-native-svg, which is deferred until
// icons or charts are actually built.
const noIcon = () => null;

export function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: noIcon,
        tabBarIconStyle: { display: 'none' },
        tabBarLabelStyle: { fontSize: 14 },
        tabBarButtonTestID: `tab-${route.name}`,
      })}
    >
      <Tab.Screen name="Home" component={DashboardScreen} />
      <Tab.Screen name="Transactions" component={PlaceholderScreen} />
      <Tab.Screen name="Budgets" component={PlaceholderScreen} />
      <Tab.Screen name="Settings" component={PlaceholderScreen} />
    </Tab.Navigator>
  );
}
