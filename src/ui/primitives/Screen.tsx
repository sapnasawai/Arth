import type { ReactNode } from 'react';
import { ScrollView, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../theme/ThemeProvider';

interface ScreenProps extends ScrollViewProps {
  children: ReactNode;
}

/**
 * Scrollable page with the themed background and standard padding and gaps.
 * Adds the device's left/right safe-area insets (camera cutouts, rounded
 * corners, landscape notches); the header and tab bar handle top and bottom.
 */
export function Screen({
  children,
  contentContainerStyle,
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
