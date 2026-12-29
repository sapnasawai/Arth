import { Pressable, StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Names the group for screen readers, e.g. "Theme". */
  accessibilityLabel: string;
  /** Each option gets `${testID}-${value}`. */
  testID?: string;
}

/**
 * Pick one of a few options, side by side. Screen readers announce a radio
 * group with each option's selected state.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  testID,
}: SegmentedControlProps<T>) {
  const { colors, radii, spacing } = useAppTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[
        styles.group,
        {
          backgroundColor: colors.surfaceMuted,
          borderRadius: radii.md,
          padding: spacing.xs,
          gap: spacing.xs,
        },
      ]}
    >
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            accessibilityLabel={option.label}
            testID={testID ? `${testID}-${option.value}` : undefined}
            style={[
              styles.segment,
              {
                borderRadius: radii.sm,
                paddingHorizontal: spacing.sm,
              },
              selected && {
                backgroundColor: colors.surface,
                borderColor: colors.accent,
              },
            ]}
          >
            {/* Stretched, not shrink-wrapped: see SectionHeader. */}
            <Text
              variant="label"
              tone={selected ? 'accent' : 'text'}
              style={styles.label}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row' },
  segment: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  label: { alignSelf: 'stretch', textAlign: 'center' },
});
