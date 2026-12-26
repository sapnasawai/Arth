import { StyleSheet, Switch, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

interface ToggleProps {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  /** Optional second line under the label. */
  hint?: string;
  disabled?: boolean;
  testID?: string;
}

/**
 * An on/off setting with its label: the platform switch, in Arth colours.
 * The switch carries the label, so screen readers announce "label, switch, on".
 */
export function Toggle({
  label,
  value,
  onValueChange,
  hint,
  disabled = false,
  testID,
}: ToggleProps) {
  const { colors, spacing } = useAppTheme();
  return (
    <View style={[styles.row, { gap: spacing.md }]}>
      <View
        style={styles.text}
        // The switch announces the label; hide the duplicate text on both platforms.
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text>{label}</Text>
        {hint ? (
          <Text variant="caption" tone="textMuted">
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ checked: value, disabled }}
        trackColor={{ false: colors.border, true: colors.accent }}
        thumbColor={colors.surface}
        ios_backgroundColor={colors.border}
        testID={testID}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1 },
});
