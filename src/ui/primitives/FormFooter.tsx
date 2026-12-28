import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../theme/ThemeProvider';
import { useKeyboardHeight } from '../useKeyboardHeight';

interface FormFooterProps {
  children: ReactNode;
}

/**
 * Pinned action bar under a form (e.g. Save). Sits above the keyboard when it
 * is open, and above the home indicator / Android navigation bar when it is
 * not — the app draws edge-to-edge, so without the bottom inset the button
 * can end up under the system bar on 3-button navigation.
 */
export function FormFooter({ children }: FormFooterProps) {
  const { colors, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  return (
    <View
      style={[
        styles.footer,
        {
          padding: spacing.lg,
          paddingLeft: spacing.lg + insets.left,
          paddingRight: spacing.lg + insets.right,
          // The keyboard already covers the home-indicator area.
          paddingBottom: spacing.lg + (keyboardHeight > 0 ? 0 : insets.bottom),
          marginBottom: keyboardHeight,
          gap: spacing.sm,
          backgroundColor: colors.surface,
          borderTopColor: colors.separator,
        },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { borderTopWidth: StyleSheet.hairlineWidth },
});
