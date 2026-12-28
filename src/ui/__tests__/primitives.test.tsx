/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { StyleSheet, Switch, Text as RNText, View } from 'react-native';
import {
  AmountText,
  BarChart,
  Button,
  Chip,
  HorizontalBar,
  ListRow,
  SectionHeader,
  SegmentedControl,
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

// Regression for the Android "App lock" → "App" heading: a label whose box is
// shrink-wrapped to its measured width can be drawn wider than measured and
// lose its last word. Headings and button labels must take the width of their
// container instead, so there's no exact-fit box to overflow.
describe('label layout (Android text clipping)', () => {
  const labelStyle = (r: ReactTestRenderer.ReactTestRenderer, text: string) =>
    StyleSheet.flatten(
      r.root.find(n => n.type === RNText && n.props.children === text).props
        .style,
    );

  it('lets a section title fill its row', async () => {
    const r = await render(
      <ThemeProvider scheme="light">
        <SectionHeader title="App lock" />
      </ThemeProvider>,
    );
    expect(labelStyle(r, 'App lock').flex).toBe(1);
  });

  it('keeps the title filling the row when there is an action', async () => {
    const onAction = jest.fn();
    const r = await render(
      <ThemeProvider scheme="light">
        <SectionHeader
          title="Recent"
          actionLabel="See all"
          onAction={onAction}
        />
      </ThemeProvider>,
    );
    expect(labelStyle(r, 'Recent').flex).toBe(1);
    const action = r.root.find(
      n => n.props.accessibilityLabel === 'See all' && n.props.onPress,
    );
    await ReactTestRenderer.act(async () => action.props.onPress());
    expect(onAction).toHaveBeenCalled();
  });

  it('stretches a button label across the button, centred', async () => {
    const r = await render(
      <ThemeProvider scheme="light">
        <Button label="Turn on app lock" onPress={jest.fn()} />
      </ThemeProvider>,
    );
    const style = labelStyle(r, 'Turn on app lock');
    expect(style.alignSelf).toBe('stretch');
    expect(style.textAlign).toBe('center');
  });

  it('lets a chip label shrink instead of holding its measured width', async () => {
    const r = await render(
      <ThemeProvider scheme="light">
        <Chip label="Health and fitness" selected={false} onPress={jest.fn()} />
      </ThemeProvider>,
    );
    expect(labelStyle(r, 'Health and fitness').flexShrink).toBe(1);
    const chip = r.root.find(
      n => n.props.accessibilityRole === 'radio' && n.props.onPress,
    );
    expect(StyleSheet.flatten(chip.props.style).maxWidth).toBe('100%');
  });

  it('lets a section action shrink and right-align beside the title', async () => {
    const r = await render(
      <ThemeProvider scheme="light">
        <SectionHeader
          title="Monthly spending"
          actionLabel="Details ›"
          onAction={jest.fn()}
        />
      </ThemeProvider>,
    );
    expect(labelStyle(r, 'Details ›').textAlign).toBe('right');
    const action = r.root.find(
      n => n.props.accessibilityLabel === 'Details ›' && n.props.onPress,
    );
    expect(StyleSheet.flatten(action.props.style).flexShrink).toBe(1);
    // A 44pt target on its own, not only through hitSlop.
    expect(StyleSheet.flatten(action.props.style).minHeight).toBe(44);
  });

  it('gives list row text the space between leading and trailing', async () => {
    const r = await render(
      <ThemeProvider scheme="light">
        <ListRow
          title="Test Merchant"
          subtitle="Food · 12 Dec"
          trailing={<RNText>₹100</RNText>}
        />
      </ThemeProvider>,
    );
    const title = r.root.find(
      n => n.type === RNText && n.props.children === 'Test Merchant',
    );
    // The title and subtitle stretch across a column that fills the row.
    let column = title.parent;
    while (column && column.type !== View) {
      column = column.parent;
    }
    expect(StyleSheet.flatten(column?.props.style).flex).toBe(1);
    expect(title.props.numberOfLines).toBe(1);
  });
});

describe('SegmentedControl', () => {
  it('is a radio group with one selected option', async () => {
    const onChange = jest.fn();
    const r = await render(
      <ThemeProvider scheme="dark">
        <SegmentedControl
          options={[
            { value: 'a', label: 'Alpha' },
            { value: 'b', label: 'Beta' },
          ]}
          value="b"
          onChange={onChange}
          accessibilityLabel="Test group"
          testID="seg"
        />
      </ThemeProvider>,
    );
    const group = r.root.find(
      n =>
        n.props.accessibilityRole === 'radiogroup' && n.props.testID === 'seg',
    );
    expect(group.props.accessibilityLabel).toBe('Test group');
    const radios = r.root.findAll(
      n => n.props.accessibilityRole === 'radio' && n.props.onPress,
    );
    expect(radios.map(n => n.props.accessibilityState.selected)).toEqual([
      false,
      true,
    ]);
    for (const radio of radios) {
      expect(
        StyleSheet.flatten(radio.props.style).minHeight,
      ).toBeGreaterThanOrEqual(48);
    }
    await ReactTestRenderer.act(async () => radios[0].props.onPress());
    expect(onChange).toHaveBeenCalledWith('a');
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

// Off switches used the border colour, about 1.3:1 against a card, so they
// were nearly invisible; and Toggle's dark-theme thumb matched the card.
describe('switch colours (contrast)', () => {
  it.each([
    ['light', lightColors],
    ['dark', darkColors],
  ] as const)(
    'gives toggle rows and Toggle a visible off track and thumb (%s)',
    async (scheme, colors) => {
      const r = await render(
        <ThemeProvider scheme={scheme}>
          <ListRow
            title="Row"
            toggle={{ value: false, onValueChange: jest.fn() }}
          />
          <Toggle label="Toggle" value={false} onValueChange={jest.fn()} />
        </ThemeProvider>,
      );
      const switches = r.root.findAllByType(Switch);
      expect(switches).toHaveLength(2);
      for (const s of switches) {
        expect(s.props.trackColor.false).toBe(colors.textMuted);
        expect(s.props.ios_backgroundColor).toBe(colors.textMuted);
        expect(s.props.thumbColor).toBe(
          scheme === 'dark' ? colors.text : colors.surface,
        );
      }
    },
  );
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
    // One summary for screen readers, announced as an image.
    const chart = r.root.find(
      n => n.props.accessibilityLabel === 'Test chart' && n.type === View,
    );
    expect(chart.props.accessibilityRole).toBe('image');
  });
  it('outlines ordinary bars so they stay visible on a dark card', async () => {
    const r = await render(
      <ThemeProvider scheme="dark">
        <BarChart
          accessibilityLabel="Test chart"
          data={[
            { key: 'a', label: 'Oct', value: 10 },
            { key: 'b', label: 'Nov', value: 20, highlight: true },
            { key: 'c', label: 'Dec', value: 0, muted: true },
          ]}
        />
      </ThemeProvider>,
    );
    const style = (key: string) =>
      StyleSheet.flatten(
        r.root.findByProps({ testID: `bar-${key}` }).props.style,
      );
    expect(style('a').backgroundColor).toBe(darkColors.accentMuted);
    expect(style('a').borderColor).toBe(darkColors.accent);
    expect(style('a').borderWidth).toBe(1);
    // The highlight is filled, not outlined; an empty slot stays plain.
    expect(style('b').borderWidth).toBeUndefined();
    expect(style('c').borderWidth).toBeUndefined();
    // Month labels stay on one line at large font sizes.
    const label = r.root.find(
      n => n.type === RNText && n.props.children === 'Oct',
    );
    expect(label.props.numberOfLines).toBe(1);
    expect(label.props.adjustsFontSizeToFit).toBe(true);
  });
});
