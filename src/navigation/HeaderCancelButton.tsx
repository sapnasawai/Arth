import { Pressable, StyleSheet } from 'react-native';
import { Text, useAppTheme } from '../ui';

/**
 * "Cancel" at the start of an iOS modal's header. A swipe down also closes
 * the sheet, but that gesture isn't discoverable and isn't available to
 * VoiceOver or Switch Control users, so every modal needs a visible way out.
 */
export function HeaderCancelButton({ onPress }: { onPress: () => void }) {
  const { spacing } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Cancel"
      testID="header-cancel"
      style={({ pressed }) => [
        styles.target,
        { paddingHorizontal: spacing.xs, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Text tone="accent">Cancel</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
});
