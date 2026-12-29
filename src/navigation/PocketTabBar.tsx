import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useState } from 'react';
import {
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text as RNText,
  View,
} from 'react-native';
import { Icon, type IconName, useAppTheme } from '../ui';
import type { MainTabParamList } from './types';

const TAB_ICONS: Record<keyof MainTabParamList, IconName> = {
  Home: 'home',
  Transactions: 'list',
  Budgets: 'pie-chart',
  Settings: 'settings',
};

const ADD_SIZE = 60;
// How far the Add button rises above the bar. The bar's own box includes this
// strip (transparent), so the button's whole hit area sits inside its parent:
// Android doesn't deliver touches to children drawn outside their parent.
const ADD_RAISE = 20;
// The tabs' minimum height; they grow with larger text, and the bar follows.
const BAR_HEIGHT = 56;
// Tab labels are short and on screen everywhere; past this they'd crowd out
// the icons. The tab's accessibility label still carries the full name.
const LABEL_MAX_SCALE = 1.4;

/**
 * Bottom navigation for the Pocket direction: two tabs, a raised Add button,
 * two tabs. Logging a spend is the app's most frequent action, so it gets the
 * centre of the thumb zone on every tab.
 */
export function PocketTabBar({
  state,
  descriptors,
  navigation,
  insets,
}: BottomTabBarProps) {
  const { colors, typography } = useAppTheme();
  // Measured, so the bar's background and the raised Add button follow the
  // tabs when larger text makes them taller than the minimum.
  const [tabHeight, setTabHeight] = useState(BAR_HEIGHT);
  const onTabLayout = (event: LayoutChangeEvent) => {
    const height = Math.max(
      BAR_HEIGHT,
      Math.ceil(event.nativeEvent.layout.height),
    );
    setTabHeight(prev => (prev === height ? prev : height));
  };

  const tabs = state.routes.map((route, index) => {
    const { options } = descriptors[route.key];
    const focused = state.index === index;
    const tint = focused ? colors.accent : colors.textMuted;
    const name = route.name as keyof MainTabParamList;

    const onPress = () => {
      const event = navigation.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });
      if (!focused && !event.defaultPrevented) {
        navigation.navigate(route.name, route.params);
      }
    };
    const onLongPress = () =>
      navigation.emit({ type: 'tabLongPress', target: route.key });

    return (
      <Pressable
        key={route.key}
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        // The title only: role "tab" and the tablist already give the
        // position, so "Home, tab, 1 of 4" would be read twice.
        accessibilityLabel={options.tabBarAccessibilityLabel ?? route.name}
        testID={options.tabBarButtonTestID}
        onLayout={index === 0 ? onTabLayout : undefined}
        style={styles.tab}
      >
        <Icon
          name={TAB_ICONS[name]}
          size={24}
          tone={focused ? 'accent' : 'textMuted'}
          selected={focused}
        />
        {/* Shrinks to fit instead of truncating: on narrow screens (e.g. a
            folded iPhone) "Transactions" otherwise renders as "Transacti…". */}
        <RNText
          style={[
            typography.caption,
            styles.label,
            { color: tint },
            focused ? styles.labelSelected : styles.labelIdle,
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={LABEL_MAX_SCALE}
        >
          {route.name}
        </RNText>
      </Pressable>
    );
  });

  const addButton = (
    <View key="add" style={[styles.addSlot, { height: tabHeight + ADD_RAISE }]}>
      <Pressable
        onPress={() => navigation.navigate('AddExpense')}
        accessibilityRole="button"
        accessibilityLabel="Add spend or income"
        testID="add-spend"
        style={({ pressed }) => [
          styles.addButton,
          {
            backgroundColor: colors.accent,
            borderColor: colors.surface,
            shadowColor: colors.accent,
            // Press feedback without bounce: a slight dim, no scale.
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <Icon name="plus" size={28} tone="onAccent" selected />
      </Pressable>
    </View>
  );

  const middle = Math.ceil(tabs.length / 2);
  return (
    <View style={styles.container}>
      <View
        style={[
          styles.bar,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.separator,
            height: tabHeight + insets.bottom,
          },
        ]}
      />
      <View
        accessibilityRole="tablist"
        style={[
          styles.row,
          {
            paddingBottom: insets.bottom,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        {[...tabs.slice(0, middle), addButton, ...tabs.slice(middle)]}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingTop: ADD_RAISE },
  // The visible bar, drawn behind the row so the Add button can overlap its top edge.
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  tab: {
    flex: 1,
    minHeight: BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  label: { textAlign: 'center' },
  labelIdle: { fontWeight: '500' },
  labelSelected: { fontWeight: '600' },
  addSlot: {
    flex: 1,
    alignItems: 'center',
    // The button's top third rises above the bar's top edge, so it reads as
    // raised; the slot's height (tab height + raise) is set inline.
  },
  addButton: {
    width: ADD_SIZE,
    height: ADD_SIZE,
    borderRadius: ADD_SIZE / 2,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
});
