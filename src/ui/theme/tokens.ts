import type { TextStyle } from 'react-native';

/**
 * Design tokens: the only place raw colours, sizes and type styles live.
 * Screens and components read them through useAppTheme(), never hard-code them.
 *
 * Palette: restrained neutrals plus one teal accent. Text/background pairs meet
 * WCAG AA contrast (≥ 4.5:1) in both themes.
 */
export interface ColorTokens {
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  accentMuted: string;
  onAccent: string;
  positive: string;
  negative: string;
  warning: string;
}

export const lightColors: ColorTokens = {
  background: '#F5F6F8',
  surface: '#FFFFFF',
  surfaceMuted: '#ECEFF3',
  border: '#E1E5EA',
  text: '#0F172A',
  textMuted: '#556070',
  accent: '#0F766E',
  accentMuted: '#D3EFEB',
  onAccent: '#FFFFFF',
  positive: '#15803D',
  negative: '#B91C1C',
  warning: '#B45309',
};

export const darkColors: ColorTokens = {
  background: '#0B0F14',
  surface: '#131922',
  surfaceMuted: '#1C2430',
  border: '#263142',
  text: '#E8ECF1',
  textMuted: '#9AA4B2',
  accent: '#2DD4BF',
  accentMuted: '#123F3B',
  onAccent: '#04201D',
  positive: '#4ADE80',
  negative: '#F87171',
  warning: '#FBBF24',
};

/**
 * Categorical colours for charts and category markers. Same in both themes;
 * each carries white text at ≥ 5:1. Always pair a colour with a text label.
 */
export const chartPalette = [
  '#C2410C',
  '#15803D',
  '#1D4ED8',
  '#7E22CE',
  '#0E7490',
  '#4338CA',
  '#BE185D',
  '#B91C1C',
  '#475569',
] as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = { sm: 8, md: 12, lg: 20, pill: 999 } as const;

export type TextVariant =
  | 'display'
  | 'title'
  | 'heading'
  | 'body'
  | 'label'
  | 'caption';

// Sizes scale with the user's system font size (allowFontScaling is on by default).
export const typography: Record<TextVariant, TextStyle> = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '700' },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 20, fontWeight: '400' },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
};

export interface Theme {
  dark: boolean;
  colors: ColorTokens;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
}

export const lightTheme: Theme = {
  dark: false,
  colors: lightColors,
  spacing,
  radii,
  typography,
};

export const darkTheme: Theme = {
  dark: true,
  colors: darkColors,
  spacing,
  radii,
  typography,
};
