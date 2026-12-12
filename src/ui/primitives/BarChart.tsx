import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

export interface BarDatum {
  key: string;
  label: string;
  value: number;
  highlight?: boolean;
}

interface BarChartProps {
  data: readonly BarDatum[];
  height?: number;
  /** One sentence summarising the chart; screen readers can't see bars. */
  accessibilityLabel: string;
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
}: BarChartProps) {
  const { colors, radii, spacing } = useAppTheme();
  const fractions = barFractions(data.map(d => d.value));

  return (
    <View accessible accessibilityLabel={accessibilityLabel}>
      <View style={[styles.bars, { height, gap: spacing.sm }]}>
        {data.map((d, i) => (
          <View key={d.key} style={styles.column}>
            <View
              testID={`bar-${d.key}`}
              style={{
                // Keep a sliver visible for zero so the month still reads as a slot.
                height: Math.max(2, fractions[i] * height),
                borderRadius: radii.sm,
                backgroundColor: d.highlight
                  ? colors.accent
                  : colors.accentMuted,
              }}
            />
          </View>
        ))}
      </View>
      <View style={[styles.labels, { gap: spacing.sm, marginTop: spacing.xs }]}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end' },
  column: { flex: 1, justifyContent: 'flex-end' },
  labels: { flexDirection: 'row' },
  label: { flex: 1, textAlign: 'center' },
});
