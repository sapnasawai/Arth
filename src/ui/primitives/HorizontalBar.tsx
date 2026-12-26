import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';
import { clampFraction } from './ProgressBar';

interface HorizontalBarProps {
  /** Bar length as a fraction of the track, 0–1; clamped. */
  fraction: number;
  /** Fill colour, e.g. a category colour. */
  color: string;
  testID?: string;
}

/**
 * A plain horizontal bar for charts. Decorative: put it inside an element
 * whose accessibilityLabel states the value, because screen readers can't
 * read a bar's length.
 */
export function HorizontalBar({ fraction, color, testID }: HorizontalBarProps) {
  const { colors, radii } = useAppTheme();
  const value = clampFraction(fraction);
  // A sliver stays visible for tiny non-zero values.
  const width = value > 0 ? `${Math.max(2, value * 100)}%` : '0%';
  return (
    <View
      style={[
        styles.track,
        { borderRadius: radii.pill, backgroundColor: colors.surfaceMuted },
      ]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <View
        testID={testID}
        style={[styles.fill, { width, backgroundColor: color }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, overflow: 'hidden' },
  fill: { height: '100%' },
});
