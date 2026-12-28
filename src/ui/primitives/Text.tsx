import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';
import type { ColorTokens, TextVariant } from '../theme/tokens';

export type TextTone = keyof Pick<
  ColorTokens,
  | 'text'
  | 'textMuted'
  | 'accent'
  | 'positive'
  | 'negative'
  | 'warning'
  | 'highlight'
  | 'onAccent'
>;

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  tone?: TextTone;
  /** Equal-width digits so amounts line up in columns. */
  tabular?: boolean;
}

export function Text({
  variant = 'body',
  tone = 'text',
  tabular = false,
  style,
  ...rest
}: TextProps) {
  const { colors, typography } = useAppTheme();
  return (
    <RNText
      style={[
        typography[variant],
        { color: colors[tone] },
        tabular && { fontVariant: ['tabular-nums'] },
        style,
      ]}
      {...rest}
    />
  );
}
