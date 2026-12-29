import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

export interface BarDatum {
  key: string;
  label: string;
  value: number;
  highlight?: boolean;
  /** Drawn as an empty slot, e.g. a day that hasn't happened yet. */
  muted?: boolean;
}

interface BarChartProps {
  data: readonly BarDatum[];
  height?: number;
  /** One sentence summarising the chart; screen readers can't see bars. */
  accessibilityLabel: string;
  /** Thin bars with small gaps, for many bars such as every day of a month. */
  compact?: boolean;
  /** Hide the per-bar labels, e.g. when the caller draws its own axis. */
  showLabels?: boolean;
  testID?: string;
}

/** Bar heights as fractions of the tallest bar. Negative values count as 0. */
export function barFractions(values: readonly number[]): number[] {
  const max = Math.max(0, ...values);
  return values.map(v => (max === 0 ? 0 : Math.max(0, v) / max));
}

/**
 * Simple vertical bar chart built from Views — no chart or SVG library needed
 * for this level of detail.
 */
export function BarChart({
  data,
  height = 120,
  accessibilityLabel,
  compact = false,
  showLabels = true,
  testID,
}: BarChartProps) {
  const { colors, radii, spacing } = useAppTheme();
  const fractions = barFractions(data.map(d => d.value));
  const gap = compact ? 2 : spacing.sm;

  return (
    <View
      accessible
      // One summary for the whole chart; the bars are drawn, not read.
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      <View style={[styles.bars, { height, gap }]}>
        {data.map((d, i) => (
          <View key={d.key} style={styles.column}>
            <View
              testID={`bar-${d.key}`}
              style={{
                // Keep a sliver visible for zero so the month still reads as a slot.
                height: Math.max(2, fractions[i] * height),
                borderRadius: compact ? radii.sm / 4 : radii.sm,
                backgroundColor: d.muted
                  ? colors.surfaceMuted
                  : d.highlight
                  ? colors.accent
                  : colors.accentMuted,
                // accentMuted alone is barely visible on a card (about 1.5:1
                // in dark mode, 1.2:1 in light). An accent outline keeps the
                // bar visible, and filled-vs-outlined marks the highlighted
                // bar without relying on colour alone.
                ...(d.muted || d.highlight
                  ? null
                  : { borderWidth: 1, borderColor: colors.accent }),
              }}
            />
          </View>
        ))}
      </View>
      {showLabels ? (
        <View style={[styles.labels, { gap, marginTop: spacing.xs }]}>
          {data.map(d => (
            <Text
              key={d.key}
              variant="caption"
              tone="textMuted"
              style={styles.label}
              // One line, shrunk at large font sizes, so month names don't
              // break mid-word in narrow columns. The chart's label says it all.
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
            >
              {d.label}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end' },
  column: { flex: 1, justifyContent: 'flex-end' },
  labels: { flexDirection: 'row' },
  label: { flex: 1, textAlign: 'center' },
});
