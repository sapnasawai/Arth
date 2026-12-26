import { Pressable, StyleSheet } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

interface ButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  /**
   * `secondary`: outlined in the accent colour, for the lesser of two choices.
   * `danger`: outlined in the negative colour, for destructive actions like Delete.
   */
  variant?: 'primary' | 'secondary' | 'danger';
}

/** Primary action button: full width, accent colour, dimmed when disabled. */
export function Button({
  label,
  onPress,
  disabled = false,
  accessibilityLabel,
  testID,
  variant = 'primary',
}: ButtonProps) {
  const danger = variant === 'danger';
  const outlined = variant !== 'primary';
  const { colors, radii, spacing } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: outlined ? 'transparent' : colors.accent,
          borderWidth: outlined ? 1 : 0,
          borderColor: danger ? colors.negative : colors.accent,
          borderRadius: radii.md,
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.lg,
          opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
        },
      ]}
    >
      {/* Stretched to the button's width and centred, rather than
          shrink-wrapped: on Android a shrink-wrapped label can be drawn wider
          than it was measured and wrap oddly (see SectionHeader). */}
      <Text
        variant="heading"
        tone={danger ? 'negative' : outlined ? 'accent' : 'onAccent'}
        style={styles.label}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  label: { alignSelf: 'stretch', textAlign: 'center' },
});
