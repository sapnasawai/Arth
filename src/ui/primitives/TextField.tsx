import { StyleSheet, TextInput, type TextInputProps } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';

/** Single-line text input styled with the theme. */
export function TextField({ style, ...rest }: TextInputProps) {
  const { colors, radii, spacing, typography } = useAppTheme();
  return (
    <TextInput
      placeholderTextColor={colors.textMuted}
      style={[
        typography.body,
        styles.field,
        {
          color: colors.text,
          backgroundColor: colors.surface,
          borderColor: colors.borderStrong,
          borderRadius: radii.md,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.md,
        },
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  field: { borderWidth: 1 },
});
