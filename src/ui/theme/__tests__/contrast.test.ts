import { contrastRatio, relativeLuminance } from '../contrast';
import {
  chartPalette,
  darkColors,
  lightColors,
  type ColorTokens,
} from '../tokens';

// WCAG AA: 4.5:1 for normal text, 3:1 for large text and meaningful graphics.
const TEXT = 4.5;
const GRAPHIC = 3;

const themes = [
  ['light', lightColors],
  ['dark', darkColors],
] as const;

// Roles drawn as text directly on a page or card.
const textRoles: (keyof ColorTokens)[] = [
  'text',
  'textMuted',
  'accent',
  'highlight',
  'positive',
  'negative',
  'warning',
];
const backgrounds: (keyof ColorTokens)[] = [
  'background',
  'surface',
  'surfaceRaised',
];

describe('contrast helpers', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBe(1);
    expect(relativeLuminance('#FFFFFF')).toBe(1);
    // Order doesn't matter.
    expect(contrastRatio('#0B6E4F', '#FFFFFF')).toBe(
      contrastRatio('#FFFFFF', '#0B6E4F'),
    );
  });

  it('rejects colours it cannot measure', () => {
    expect(() => relativeLuminance('red')).toThrow();
    expect(() => relativeLuminance('#FFF')).toThrow();
  });
});

describe.each(themes)('%s theme', (_name, colors) => {
  const pairs = textRoles.flatMap(fg =>
    backgrounds.map(bg => [fg, bg] as const),
  );

  it.each(pairs)('%s text on %s is at least 4.5:1', (fg, bg) => {
    expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(TEXT);
  });

  it.each(['text', 'textMuted'] as const)(
    '%s on surfaceMuted is at least 4.5:1',
    fg => {
      expect(
        contrastRatio(colors[fg], colors.surfaceMuted),
      ).toBeGreaterThanOrEqual(TEXT);
    },
  );

  it('text on accentMuted (selected chips) is at least 4.5:1', () => {
    expect(
      contrastRatio(colors.text, colors.accentMuted),
    ).toBeGreaterThanOrEqual(TEXT);
  });

  it.each(backgrounds)(
    'borderStrong (control outlines) on %s is at least 3:1',
    bg => {
      expect(
        contrastRatio(colors.borderStrong, colors[bg]),
      ).toBeGreaterThanOrEqual(GRAPHIC);
    },
  );

  it('borderStrong (chip outline) on surfaceMuted is at least 3:1', () => {
    expect(
      contrastRatio(colors.borderStrong, colors.surfaceMuted),
    ).toBeGreaterThanOrEqual(GRAPHIC);
  });

  it('onAccent on accent is at least 4.5:1', () => {
    expect(
      contrastRatio(colors.onAccent, colors.accent),
    ).toBeGreaterThanOrEqual(TEXT);
  });

  it('onHighlight on highlight is at least 4.5:1', () => {
    expect(
      contrastRatio(colors.onHighlight, colors.highlight),
    ).toBeGreaterThanOrEqual(TEXT);
  });

  it('the pocket arc fill stands out from its track (3:1)', () => {
    expect(contrastRatio(colors.accent, colors.track)).toBeGreaterThanOrEqual(
      GRAPHIC,
    );
  });

  // Status colours mean status only; the highlight must not pass for a warning.
  it('keeps warning and highlight distinct colours', () => {
    expect(colors.warning).not.toBe(colors.highlight);
  });
});

describe('chartPalette', () => {
  const surfaces = [
    ['light surface', lightColors.surface],
    ['dark surface', darkColors.surface],
    ['light background', lightColors.background],
    ['dark background', darkColors.background],
  ] as const;

  it.each(chartPalette.map(c => [c] as const))(
    '%s is visible on both themes (3:1) and carries white text (4.5:1)',
    color => {
      for (const [, surface] of surfaces) {
        expect(contrastRatio(color, surface)).toBeGreaterThanOrEqual(GRAPHIC);
      }
      // White glyphs or initials may be drawn on category colours.
      expect(contrastRatio(color, '#FFFFFF')).toBeGreaterThanOrEqual(TEXT);
    },
  );

  it('has no duplicate colours', () => {
    expect(new Set(chartPalette).size).toBe(chartPalette.length);
  });
});
