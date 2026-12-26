/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Text as RNText, StyleSheet, Switch } from 'react-native';
import {
  AmountText,
  BarChart,
  HorizontalBar,
  ThemeProvider,
  Toggle,
  useAppTheme,
} from '..';
import { barFractions } from '../primitives/BarChart';
import { clampFraction } from '../primitives/ProgressBar';
import { darkColors, lightColors } from '../theme/tokens';

async function render(element: React.ReactElement) {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(element);
  });
  return renderer;
}

describe('ThemeProvider', () => {
  function Probe() {
    const { dark, colors } = useAppTheme();
    return <RNText testID="probe">{`${dark}:${colors.background}`}</RNText>;
  }

  it.each([
    ['light', `false:${lightColors.background}`],
    ['dark', `true:${darkColors.background}`],
  ] as const)('provides the %s theme', async (scheme, expected) => {
    const r = await render(
      <ThemeProvider scheme={scheme}>
        <Probe />
      </ThemeProvider>,
    );
    expect(r.root.findByProps({ testID: 'probe' }).props.children).toBe(
      expected,
    );
  });
});

describe('AmountText', () => {
  const textOf = (r: ReactTestRenderer.ReactTestRenderer) =>
    r.root.findByType(RNText);

  it('formats paise in Indian style and speaks "rupees"', async () => {
    const r = await render(<AmountText paise={12_456_049} />);
    expect(textOf(r).props.children).toBe('₹1,24,560');
    expect(textOf(r).props.accessibilityLabel).toBe('1,24,560 rupees');
  });

  it('masks the amount on screen and for screen readers when hidden', async () => {
    const r = await render(<AmountText paise={12_456_049} hidden />);
    expect(textOf(r).props.children).toBe('₹ ••••');
    expect(textOf(r).props.accessibilityLabel).toBe('Amount hidden');
  });

  it('supports the compact form', async () => {
    const r = await render(<AmountText paise={45_00_000} compact />);
    expect(textOf(r).props.children).toBe('₹45K');
  });
});

describe('clampFraction', () => {
  it.each([
    [0.4, 0.4],
    [-0.2, 0],
    [1.7, 1],
    [Number.NaN, 0],
  ])('clamps %p to %p', (input, expected) => {
    expect(clampFraction(input)).toBe(expected);
  });
});

describe('barFractions', () => {
  it('scales bars relative to the tallest', () => {
    expect(barFractions([50, 100, 25])).toEqual([0.5, 1, 0.25]);
  });

  it('handles all-zero and negative values without dividing by zero', () => {
    expect(barFractions([0, 0])).toEqual([0, 0]);
    expect(barFractions([-10, 20])).toEqual([0, 1]);
    expect(barFractions([])).toEqual([]);
  });
});

describe('Toggle', () => {
  async function mountToggle(hint?: string) {
    const onValueChange = jest.fn();
    const r = await render(
      <ThemeProvider scheme="light">
        <Toggle
          label="Test setting"
          hint={hint}
          value={false}
          onValueChange={onValueChange}
          testID="toggle"
        />
      </ThemeProvider>,
    );
    const row = r.root.find(
      n => n.props.testID === 'toggle' && typeof n.props.onPress === 'function',
    );
    return { r, row, onValueChange };
  }

  it('is one labelled switch row; tapping the label toggles it', async () => {
    const { row, onValueChange } = await mountToggle();
    expect(row.props.accessibilityRole).toBe('switch');
    expect(row.props.accessibilityLabel).toBe('Test setting');
    expect(row.props.accessibilityState).toEqual({
      checked: false,
      disabled: false,
    });
    await ReactTestRenderer.act(async () => row.props.onPress());
    expect(onValueChange).toHaveBeenCalledWith(true);
  });

  it('reads the hint as part of the label, not as a hint', async () => {
    const { row } = await mountToggle('Replaces your rule (Food)');
    expect(row.props.accessibilityLabel).toBe(
      'Test setting. Replaces your rule (Food)',
    );
    expect(row.props.accessibilityHint).toBeUndefined();
  });

  it('also toggles from the switch itself, hidden from screen readers', async () => {
    const { r, onValueChange } = await mountToggle();
    const control = r.root.findByType(Switch);
    expect(control.props.importantForAccessibility).toBe('no-hide-descendants');
    await ReactTestRenderer.act(async () => control.props.onValueChange(true));
    expect(onValueChange).toHaveBeenCalledWith(true);
  });
});

describe('HorizontalBar', () => {
  const widthOf = async (fraction: number) => {
    const r = await render(
      <ThemeProvider scheme="dark">
        <HorizontalBar fraction={fraction} color="#000000" testID="fill" />
      </ThemeProvider>,
    );
    return StyleSheet.flatten(
      r.root.find(n => n.props.testID === 'fill' && n.props.style).props.style,
    ).width;
  };

  it('fills its share of the track, clamped, with a sliver for tiny values', async () => {
    expect(await widthOf(0.5)).toBe('50%');
    expect(await widthOf(1.4)).toBe('100%');
    expect(await widthOf(0.001)).toBe('2%');
    expect(await widthOf(0)).toBe('0%');
    expect(await widthOf(-1)).toBe('0%');
  });
});

describe('BarChart', () => {
  it('draws muted slots and can hide its labels', async () => {
    const r = await render(
      <ThemeProvider scheme="light">
        <BarChart
          compact
          showLabels={false}
          accessibilityLabel="Test chart"
          data={[
            { key: 'a', label: 'A', value: 10, highlight: true },
            { key: 'b', label: 'B', value: 0, muted: true },
          ]}
        />
      </ThemeProvider>,
    );
    const bg = (key: string) =>
      StyleSheet.flatten(
        r.root.findByProps({ testID: `bar-${key}` }).props.style,
      ).backgroundColor;
    expect(bg('a')).toBe(lightColors.accent);
    expect(bg('b')).toBe(lightColors.surfaceMuted);
    expect(r.root.findAllByType(RNText)).toHaveLength(0);
  });
});
