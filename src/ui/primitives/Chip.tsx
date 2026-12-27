import { Pressable, StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Optional colour dot, e.g. a category colour. */
  dotColor?: string;
  /** Spoken instead of `label` when the visible text is abbreviated. */
  accessibilityLabel?: string;
  testID?: string;
}

/** A selectable pill. Screen readers announce it as a radio option in a group. */
export function Chip({
  label,
  selected,
  onPress,
  dotColor,
  accessibilityLabel,
  testID,
}: ChipProps) {
  const { colors, radii, spacing } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      testID={testID}
      hitSlop={4}
      style={[
        styles.chip,
        {
          borderRadius: radii.pill,
          paddingHorizontal: spacing.md,
          gap: spacing.xs,
          backgroundColor: selected ? colors.accentMuted : colors.surface,
          borderColor: selected ? colors.accent : colors.border,
        },
      ]}
    >
      {dotColor ? (
        <View style={[styles.dot, { backgroundColor: dotColor }]} />
      ) : null}
      {/* Allowed to shrink (and wrap) rather than holding its measured width:
          on Android a label sized exactly to its text can be drawn wider than
          measured and lose its last word (see SectionHeader). */}
      <Text
        variant="label"
        tone={selected ? 'accent' : 'text'}
        style={styles.label}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    maxWidth: '100%',
    borderWidth: 1,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  label: { flexShrink: 1, textAlign: 'center' },
});
