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
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={actionAccessibilityLabel ?? actionLabel}
          hitSlop={8}
        >
          <Text variant="label" tone="accent">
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
});
