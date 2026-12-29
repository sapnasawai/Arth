import { Pressable, StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Spoken instead of `actionLabel`, when the visible text alone is vague. */
  actionAccessibilityLabel?: string;
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
  actionAccessibilityLabel,
}: SectionHeaderProps) {
  const { spacing } = useAppTheme();
  return (
    <View style={[styles.row, { gap: spacing.md }]}>
      {/* The title fills the row instead of shrink-wrapping to its measured
          width. On Android a shrink-wrapped label can be drawn slightly wider
          than it was measured, which wraps its last word onto a clipped second
          line ("App lock" showed as "App"). Filling the row also lets a long
          title wrap properly at large font sizes. */}
      <Text variant="heading" accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {actionLabel && onAction ? (
        // The action may shrink and wrap too, so at large font sizes neither
        // label is pushed out of the row or clipped.
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={actionAccessibilityLabel ?? actionLabel}
          hitSlop={8}
          style={styles.action}
        >
          <Text variant="label" tone="accent" style={styles.actionLabel}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { flex: 1 },
  // 44pt tall on its own; hitSlop alone doesn't count as the target size.
  action: {
    flexShrink: 1,
    maxWidth: '50%',
    minHeight: 44,
    justifyContent: 'center',
  },
  actionLabel: { textAlign: 'right' },
});
