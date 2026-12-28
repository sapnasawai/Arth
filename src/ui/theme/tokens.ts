import type { TextStyle } from 'react-native';

/**
 * Design tokens: the only place raw colours, sizes and type styles live.
 * Screens and components read them through useAppTheme(), never hard-code them.
 *
 * Direction "Pocket": warm, friendly everyday money. Greenish-warm neutrals,
 * one jade accent for actions and selection, and a marigold highlight for the
 * occasional moment worth noticing. Status colours (positive, negative,
 * warning) mean status only — never brand or decoration — and are always
 * paired with text or an icon.
 *
 * Every text role meets WCAG AA (≥ 4.5:1) on background and surface in both
 * themes; theme/__tests__/contrast.test.ts enforces it, so edit values freely
 * but keep that test green.
 */
export interface ColorTokens {
  /** The screen behind everything. */
  background: string;
  /** Grouped content, cards, inputs. */
  surface: string;
  /** Floating controls (e.g. the tab bar's Add button ring); lighter than surface in dark mode. */
  surfaceRaised: string;
  /** Quiet fills inside a surface: unselected segments, chips. */
  surfaceMuted: string;
  /** Control and input outlines. */
  border: string;
  /** Outline of a control (text field, unselected chip): ≥ 3:1 on background and surface (WCAG 1.4.11). */
  borderStrong: string;
  /** Hairline dividers between rows. */
  separator: string;
  /** Unfilled part of progress bars and the pocket arc. */
  track: string;
  text: string;
  textMuted: string;
  /** Primary actions, selection, key state. */
  accent: string;
  accentMuted: string;
  onAccent: string;
  /** Marigold: a rare highlight (e.g. a streak or a tip), never a status. */
  highlight: string;
  onHighlight: string;
  positive: string;
  negative: string;
  warning: string;
}

export const lightColors: ColorTokens = {
  background: '#F3F6F4',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  surfaceMuted: '#E8EFEB',
  border: '#D5DFD9',
  borderStrong: '#748A7E',
  separator: '#E3EAE6',
  track: '#DCE6E0',
  text: '#17201B',
  textMuted: '#56635C',
  accent: '#0B6E4F',
  accentMuted: '#D4EDE3',
  onAccent: '#FFFFFF',
  highlight: '#A65300',
  onHighlight: '#FFFFFF',
  positive: '#1A7F37',
  negative: '#B3261E',
  // Golden-olive rather than orange, so a warning never reads as the marigold highlight.
  warning: '#8A6100',
};

export const darkColors: ColorTokens = {
  background: '#0E1412',
  surface: '#161E1B',
  surfaceRaised: '#1C2622',
  surfaceMuted: '#1E2925',
  border: '#2C3934',
  borderStrong: '#6F8178',
  separator: '#25312C',
  track: '#24302B',
  text: '#EDF3EF',
  textMuted: '#A3B2AA',
  accent: '#4FD1A5',
  accentMuted: '#123B2E',
  onAccent: '#06281D',
  highlight: '#FFB547',
  onHighlight: '#2B1700',
  positive: '#6FD98C',
  negative: '#FF8A80',
  warning: '#E6C84F',
};

/**
 * Categorical colours for charts and category markers. Same in both themes:
 * earthy mid-tones that sit beside jade and marigold. Each keeps ≥ 3:1 against
 * both themes' surfaces (so marks stay visible) and white text at ≥ 4.5:1 (for
 * white glyphs on a filled tile). Always pair a colour with a text label.
 */
export const chartPalette = [
  '#B5532E', // terracotta
  '#3F7D3A', // leaf
  '#2F6FA3', // steel blue
  '#9A5298', // plum
  '#1F7A80', // teal
  '#5C63B6', // indigo
  '#B4466A', // rose
  '#BC4040', // brick
  '#64716B', // slate
] as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

// Generous, rounded shapes for a friendly feel. Nest concentrically: an inner
// corner = outer radius − padding (e.g. an md 16 chip inside an xl 28 card with 12 padding).
export const radii = { sm: 10, md: 16, lg: 24, xl: 28, pill: 999 } as const;

export type TextVariant =
  | 'amount'
  | 'display'
  | 'title'
  | 'heading'
  | 'body'
  | 'label'
  | 'caption';

// Sizes scale with the user's system font size (allowFontScaling is on by default).
// Large sizes tighten tracking slightly; the system font's default spacing is
// tuned for body text and looks loose at display sizes.
export const typography: Record<TextVariant, TextStyle> = {
  // The hero figure (e.g. what's left in today's pocket). Tabular so digits
  // don't shift as the number changes.
  amount: {
    fontSize: 40,
    lineHeight: 46,
    fontWeight: '700',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  display: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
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
