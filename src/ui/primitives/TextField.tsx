import type { ComponentRef, Ref } from 'react';
import { StyleSheet, TextInput, type TextInputProps } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';

interface TextFieldProps extends TextInputProps {
  /** Lets a form move focus to this field (returnKeyType="next" chains). */
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

/** Single-line text input styled with the theme. */
export function TextField({ style, ...rest }: TextFieldProps) {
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
