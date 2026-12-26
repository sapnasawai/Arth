import { StyleSheet, Switch, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

interface SwitchRowProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  testID?: string;
}

/** An on/off setting: label (and optional explanation) beside a switch. */
export function SwitchRow({
  label,
  description,
  value,
  onValueChange,
  testID,
}: SwitchRowProps) {
  const { colors, spacing, dark } = useAppTheme();
  return (
    <View style={[styles.row, { gap: spacing.md }]}>
      <View style={styles.text}>
        <Text>{label}</Text>
        {description ? (
          <Text variant="caption" tone="textMuted">
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityHint={description}
        accessibilityState={{ checked: value }}
        trackColor={{ false: colors.border, true: colors.accent }}
        // A light thumb in both themes, so it stands out on either track.
        thumbColor={dark ? colors.text : colors.surface}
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
