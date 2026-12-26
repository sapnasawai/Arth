/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Text as RNText, Switch } from 'react-native';
import { AmountText, ThemeProvider, Toggle, useAppTheme } from '..';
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
  it('is a labelled switch that reports changes', async () => {
    const onValueChange = jest.fn();
    const r = await render(
      <ThemeProvider scheme="light">
        <Toggle
          label="Test setting"
          value={false}
          onValueChange={onValueChange}
          testID="toggle"
        />
      </ThemeProvider>,
    );
    const control = r.root.findByType(Switch);
    expect(control.props.accessibilityRole).toBe('switch');
    expect(control.props.accessibilityLabel).toBe('Test setting');
    expect(control.props.accessibilityState).toEqual({
      checked: false,
      disabled: false,
    });
    await ReactTestRenderer.act(async () => control.props.onValueChange(true));
    expect(onValueChange).toHaveBeenCalledWith(true);
  });
});
