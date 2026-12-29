import type { ReactNode } from 'react';
import { ScrollView, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../theme/ThemeProvider';

interface ScreenProps extends ScrollViewProps {
  children: ReactNode;
  /**
   * Pad the end of the content by the bottom safe area (home indicator,
   * Android navigation bar). On by default for stack screens; tab screens pass
   * false because the tab bar already sits above that area.
   */
  bottomInset?: boolean;
}

/**
 * Scrollable page with the themed background and standard padding and gaps.
 * Adds the device's left/right safe-area insets (camera cutouts, rounded
 * corners, landscape notches) and, unless `bottomInset` is false, the bottom
 * inset so the last item isn't drawn under the system navigation bar (the app
 * is edge-to-edge). The header handles the top.
 */
export function Screen({
  children,
  contentContainerStyle,
  bottomInset = true,
  ...rest
}: ScreenProps) {
  const { colors, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        {
          padding: spacing.lg,
          paddingLeft: spacing.lg + insets.left,
          paddingRight: spacing.lg + insets.right,
          paddingBottom: spacing.lg + (bottomInset ? insets.bottom : 0),
          gap: spacing.lg,
        },
        contentContainerStyle,
      ]}
      {...rest}
    >
      {children}
    </ScrollView>
  );
}
