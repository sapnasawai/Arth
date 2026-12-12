import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import { Pressable, StyleSheet, Text } from 'react-native';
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

// On every tab, so logging a spend is always one tap away.
function AddSpendButton({ tintColor }: { tintColor?: string }) {
  const navigation = useNavigation();
  return (
    <Pressable
      onPress={() => navigation.navigate('AddExpense')}
      accessibilityRole="button"
      accessibilityLabel="Add spend"
      hitSlop={8}
      testID="add-spend"
      style={styles.headerButton}
    >
      <Text style={[styles.headerButtonText, { color: tintColor }]}>+ Add</Text>
    </Pressable>
  );
}

export function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: noIcon,
        tabBarIconStyle: { display: 'none' },
        tabBarLabel: TabLabel,
        headerRight: AddSpendButton,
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
  headerButton: { paddingHorizontal: 16 },
  headerButtonText: { fontSize: 16, fontWeight: '600' },
});
