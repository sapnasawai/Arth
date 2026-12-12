import { StyleSheet, Text } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useTheme } from '@react-navigation/native';
import type { MainTabParamList, MainTabScreenProps } from './types';

// Temporary content for each tab until its feature screen exists.
// Feature PRs replace the tab's `component` in MainTabs.tsx and leave this file alone.
export function PlaceholderScreen({
  route,
}: MainTabScreenProps<keyof MainTabParamList>) {
  const { colors } = useTheme();

  return (
    // FadeIn runs on the UI thread via Reanimated: a quick on-device check that
    // Reanimated and worklets are wired up correctly.
    <Animated.View
      entering={FadeIn}
      style={[styles.container, { backgroundColor: colors.background }]}
      testID={`placeholder-${route.name}`}
    >
      <Text style={[styles.title, { color: colors.text }]}>{route.name}</Text>
      <Text style={[styles.subtitle, { color: colors.text }]}>Coming soon</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
  },
  subtitle: {
    marginTop: 8,
    fontSize: 16,
    opacity: 0.6,
  },
});
