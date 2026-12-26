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
    <View accessible accessibilityLabel={accessibilityLabel} testID={testID}>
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
