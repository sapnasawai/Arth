import { Pressable, StyleSheet, View } from 'react-native';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/iconPaths';
import { useAppTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Optional colour dot, e.g. a category colour. */
  dotColor?: string;
  /** Optional leading icon, e.g. a category's symbol. Decorative. */
  icon?: IconName;
  /** Spoken instead of `label` when the visible text is abbreviated. */
  accessibilityLabel?: string;
  /**
   * Set when the chip opens something (e.g. a calendar) instead of being one
   * option of a group: it's then announced as a button that expands.
   */
  expanded?: boolean;
  testID?: string;
}

/** A selectable pill. Screen readers announce it as a radio option in a group. */
export function Chip({
  label,
  selected,
  onPress,
  dotColor,
  icon,
  accessibilityLabel,
  expanded,
  testID,
}: ChipProps) {
  const opens = expanded !== undefined;
  const { colors, radii, spacing } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={opens ? 'button' : 'radio'}
      accessibilityState={
        opens ? { selected, expanded } : { selected, checked: selected }
      }
      accessibilityLabel={accessibilityLabel ?? label}
      testID={testID}
      hitSlop={4}
      style={[
        styles.chip,
        {
          borderRadius: radii.pill,
          paddingHorizontal: spacing.md,
          gap: spacing.xs,
          // Selected is a solid jade pill, so the choice reads at a glance
          // (and not by colour alone: radio state is announced too).
          backgroundColor: selected ? colors.accent : colors.surface,
          borderColor: selected ? colors.accent : colors.borderStrong,
        },
      ]}
    >
      {icon ? (
        <Icon name={icon} size={16} tone={selected ? 'onAccent' : 'accent'} />
      ) : null}
      {dotColor ? (
        <View style={[styles.dot, { backgroundColor: dotColor }]} />
      ) : null}
      {/* Allowed to shrink (and wrap) rather than holding its measured width:
          on Android a label sized exactly to its text can be drawn wider than
          measured and lose its last word (see SectionHeader). */}
      <Text
        variant="label"
        tone={selected ? 'onAccent' : 'text'}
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
