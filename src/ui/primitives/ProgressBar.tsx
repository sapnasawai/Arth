import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';
import type { ColorTokens } from '../theme/tokens';

interface ProgressBarProps {
  /** Fraction complete; values outside 0–1 are clamped. */
  value: number;
  tone?: keyof Pick<
    ColorTokens,
    'accent' | 'positive' | 'warning' | 'negative'
  >;
  accessibilityLabel: string;
}

export function clampFraction(value: number): number {
  if (Number.isNaN(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value));
}

export function ProgressBar({
  value,
  tone = 'accent',
  accessibilityLabel,
}: ProgressBarProps) {
  const { colors, radii } = useAppTheme();
  const fraction = clampFraction(value);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }}
      style={[
        styles.track,
        { borderRadius: radii.pill, backgroundColor: colors.surfaceMuted },
      ]}
    >
      <View
        style={[
          styles.fill,
          { width: `${fraction * 100}%`, backgroundColor: colors[tone] },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, overflow: 'hidden' },
  fill: { height: '100%' },
});
