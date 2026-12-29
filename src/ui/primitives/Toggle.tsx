import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

interface ToggleProps {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  /** Optional second line under the label. Read out as part of the label. */
  hint?: string;
  disabled?: boolean;
  testID?: string;
}

/**
 * An on/off setting with its label: the platform switch, in Arth colours.
 *
 * The whole row is one control (role switch), so the label is a big touch
 * target and screen readers announce "label. hint, switch, on". The hint is
 * part of the label, not `accessibilityHint`, because it can carry facts
 * (e.g. "Replaces your rule") and iOS users can turn hints off.
 */
export function Toggle({
  label,
  value,
  onValueChange,
  hint,
  disabled = false,
  testID,
}: ToggleProps) {
  const { colors, spacing, dark } = useAppTheme();
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      accessibilityState={{ checked: value, disabled }}
      testID={testID}
      style={[styles.row, { gap: spacing.md }]}
    >
      <View style={styles.text}>
        <Text>{label}</Text>
        {hint ? (
          <Text variant="caption" tone="textMuted">
            {hint}
          </Text>
        ) : null}
      </View>
      {/* The row is the accessible control; hide the inner switch from screen
          readers so it isn't announced twice. Tapping it directly still works. */}
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        // The off track uses textMuted, not border: border is about 1.3:1
        // against a card, so an off switch was nearly invisible.
        trackColor={{ false: colors.textMuted, true: colors.accent }}
        // A light thumb in both themes (as in ListRow's toggle): the dark-theme
        // surface colour made the thumb vanish against the card.
        thumbColor={dark ? colors.text : colors.surface}
        ios_backgroundColor={colors.textMuted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  text: { flex: 1 },
});
