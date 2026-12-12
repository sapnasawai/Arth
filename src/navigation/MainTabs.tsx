import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StyleSheet, Text } from 'react-native';
import { DashboardScreen } from '../features/dashboard/screens/DashboardScreen';
import { PlaceholderScreen } from './PlaceholderScreen';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

// Text-only tabs for now: icons need react-native-svg, which is deferred until
// icons or charts are actually built.
const noIcon = () => null;

// Shrinks to fit instead of truncating: on narrow screens (e.g. a folded
// iPhone) "Transactions" otherwise renders as "Transacti…".
function TabLabel({ color, children }: { color: string; children: string }) {
  return (
    <Text
      style={[styles.label, { color }]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
    >
      {children}
    </Text>
  );
}

export function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: noIcon,
        tabBarIconStyle: { display: 'none' },
        tabBarLabel: TabLabel,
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

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '500' },
});
