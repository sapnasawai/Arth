import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/iconPaths';
import { useAppTheme } from '../theme/ThemeProvider';
import { IconTile, type IconTileTone } from './IconTile';
import { useInListGroup } from './listGroupContext';
import { Text } from './Text';

export interface ListRowToggle {
  value: boolean;
  onValueChange: (value: boolean) => void;
}

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** A custom leading element. Prefer `icon` for the standard tile. */
  leading?: ReactNode;
  /** Draws the standard icon tile at the start of the row. */
  icon?: IconName;
  iconTone?: IconTileTone;
  trailing?: ReactNode;
  /** A short muted value at the end of the row, e.g. "Version 1.0". */
  value?: string;
  /** A trailing chevron: tapping opens another screen. */
  chevron?: boolean;
  /**
   * Makes the whole row one on/off control (role switch) with a trailing
   * switch, so the label is a big touch target. The subtitle is read as part
   * of the label.
   */
  toggle?: ListRowToggle;
  /** Title in the negative colour, for actions like "Delete all data". */
  destructive?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  /**
   * Let the title and subtitle wrap instead of truncating to one line. Use it
   * for settings and short lists; long scrolling lists keep one line.
   */
  wrap?: boolean;
  /** Extra content under the title, inside the text column (e.g. a progress bar). */
  children?: ReactNode;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** For a toggle row, the inner switch gets `${testID}-switch`. */
  testID?: string;
}

/**
 * One row of a list: optional icon tile, title and subtitle, then a value,
 * custom trailing content, a switch or a chevron. At least 48pt tall. Inside a
 * ListSection it pads itself and highlights edge to edge when pressed.
 */
export function ListRow({
  title,
  subtitle,
  leading,
  icon,
  iconTone,
  trailing,
  value,
  chevron = false,
  toggle,
  destructive = false,
  onPress,
  disabled = false,
  wrap = false,
  children,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: ListRowProps) {
  const { colors, spacing, dark } = useAppTheme();
  const grouped = useInListGroup();
  const lines = wrap ? undefined : 1;

  const content = (
    <View style={[styles.row, { gap: spacing.md }]}>
      {icon ? <IconTile name={icon} tone={iconTone} /> : leading}
      <View style={styles.text}>
        <Text tone={destructive ? 'negative' : 'text'} numberOfLines={lines}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="textMuted" numberOfLines={lines}>
            {subtitle}
          </Text>
        ) : null}
        {children ? (
          <View style={{ marginTop: spacing.xs, gap: spacing.xs }}>
            {children}
          </View>
        ) : null}
      </View>
      {value !== undefined ? (
        // May shrink and wrap, so at large text sizes it never pushes the
        // title out of the row.
        <Text tone="textMuted" tabular style={styles.value}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {toggle ? (
        // The row is the accessible control; hide the inner switch so it isn't
        // announced twice. Tapping the switch itself still works.
        <Switch
          value={toggle.value}
          onValueChange={toggle.onValueChange}
          disabled={disabled}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          // Same colours as Toggle: a visible off track and a light thumb.
          trackColor={{ false: colors.textMuted, true: colors.accent }}
          thumbColor={dark ? colors.text : colors.surface}
          ios_backgroundColor={colors.textMuted}
          testID={testID ? `${testID}-switch` : undefined}
        />
      ) : null}
      {chevron ? (
        <Icon name="chevron-right" size={20} tone="textMuted" />
      ) : null}
    </View>
  );

  const padding = grouped
    ? { paddingHorizontal: spacing.lg, paddingVertical: spacing.md }
    : { paddingVertical: spacing.sm };

  const press = toggle ? () => toggle.onValueChange(!toggle.value) : onPress;
  if (!press) {
    // Group the row so a screen reader reads it as one item.
    return (
      <View
        accessible
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        style={[styles.base, padding, disabled && styles.disabled]}
      >
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={press}
      disabled={disabled}
      accessibilityRole={toggle ? 'switch' : 'button'}
      accessibilityLabel={
        accessibilityLabel ??
        (toggle && subtitle ? `${title}. ${subtitle}` : undefined)
      }
      accessibilityHint={accessibilityHint}
      accessibilityState={
        toggle ? { checked: toggle.value, disabled } : { disabled }
      }
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        padding,
        pressed &&
          (grouped
            ? { backgroundColor: colors.surfaceMuted }
            : styles.pressedLoose),
        disabled && styles.disabled,
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 48, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1 },
  value: { flexShrink: 1, maxWidth: '50%', textAlign: 'right' },
  // Outside a grouped surface there's no edge-to-edge area to tint.
  pressedLoose: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
});
