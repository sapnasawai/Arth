import { StyleSheet, View, type ViewProps } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';

export function Card({ style, ...rest }: ViewProps) {
  const { colors, radii, spacing } = useAppTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radii.lg,
          padding: spacing.lg,
        },
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth },
});
