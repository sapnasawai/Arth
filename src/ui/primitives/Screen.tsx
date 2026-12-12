import type { ReactNode } from 'react';
import { ScrollView, type ScrollViewProps } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';

interface ScreenProps extends ScrollViewProps {
  children: ReactNode;
}

/** Scrollable page with the themed background and standard padding and gaps. */
export function Screen({
  children,
  contentContainerStyle,
  ...rest
}: ScreenProps) {
  const { colors, spacing } = useAppTheme();
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        { padding: spacing.lg, gap: spacing.lg },
        contentContainerStyle,
      ]}
      {...rest}
    >
      {children}
    </ScrollView>
  );
}
