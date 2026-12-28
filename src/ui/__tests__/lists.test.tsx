/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { StyleSheet, Switch, Text as RNText, View } from 'react-native';
import {
  Button,
  Chip,
  IconTile,
  ListGroupItem,
  ListRow,
  ListSection,
  ThemeProvider,
  categoryIcon,
} from '..';
import { Icon } from '../icons/Icon';
import { iconPaths } from '../icons/iconPaths';
import { darkColors, lightColors } from '../theme/tokens';

async function render(
  element: React.ReactElement,
  scheme: 'light' | 'dark' = 'light',
) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme={scheme}>{element}</ThemeProvider>,
    );
  });
  return r;
}

// The rendered control (not the ListRow element itself, which also carries
// the testID and onPress).
const pressable = (r: ReactTestRenderer.ReactTestRenderer, testID: string) =>
  r.root.find(
    n =>
      n.props.testID === testID &&
      typeof n.props.onPress === 'function' &&
      n.props.accessibilityRole !== undefined,
  );

describe('IconTile', () => {
  it.each([
    ['light', lightColors],
    ['dark', darkColors],
  ] as const)(
    'tints the tile and icon from the theme (%s)',
    async (scheme, colors) => {
      const r = await render(<IconTile name="wallet" />, scheme);
      const tile = r.root.findAll(
        n => n.type === View && n.props.accessibilityElementsHidden === true,
      )[0];
      expect(StyleSheet.flatten(tile.props.style).backgroundColor).toBe(
        colors.accentMuted,
      );
      expect(r.root.findByType(Icon).props.tone).toBe('accent');
    },
  );

  it('is hidden from screen readers', async () => {
    const r = await render(<IconTile name="wallet" />);
    const tile = r.root.findAll(n => n.type === View)[0];
    expect(tile.props.importantForAccessibility).toBe('no-hide-descendants');
  });
});

describe('ListRow', () => {
  it('draws an icon tile and a chevron for a navigation row', async () => {
    const onPress = jest.fn();
    const r = await render(
      <ListRow
        icon="receipt"
        title="Bills"
        chevron
        onPress={onPress}
        testID="row"
      />,
    );
    const names = r.root.findAllByType(Icon).map(i => i.props.name);
    expect(names).toEqual(['receipt', 'chevron-right']);
    const row = pressable(r, 'row');
    expect(row.props.accessibilityRole).toBe('button');
    await ReactTestRenderer.act(async () => row.props.onPress());
    expect(onPress).toHaveBeenCalled();
  });

  it('is at least 48pt tall', async () => {
    const r = await render(<ListRow title="Short" testID="row" />);
    const row = r.root.find(n => n.props.testID === 'row' && n.type === View);
    expect(
      StyleSheet.flatten(row.props.style).minHeight,
    ).toBeGreaterThanOrEqual(48);
  });

  it('wraps its text when asked, instead of truncating', async () => {
    const r = await render(
      <ListRow
        title="A long settings label"
        subtitle="And a long explanation"
        wrap
      />,
    );
    const texts = r.root.findAll(
      n => n.type === RNText && typeof n.props.children === 'string',
    );
    expect(texts.every(t => t.props.numberOfLines === undefined)).toBe(true);
  });

  it('as a toggle, is one switch control that reads its subtitle', async () => {
    const onValueChange = jest.fn();
    const r = await render(
      <ListRow
        title="App lock"
        subtitle="Face ID or PIN"
        toggle={{ value: false, onValueChange }}
        testID="lock"
      />,
    );
    const row = pressable(r, 'lock');
    expect(row.props.accessibilityRole).toBe('switch');
    expect(row.props.accessibilityLabel).toBe('App lock. Face ID or PIN');
    expect(row.props.accessibilityState).toEqual({
      checked: false,
      disabled: false,
    });
    await ReactTestRenderer.act(async () => row.props.onPress());
    expect(onValueChange).toHaveBeenCalledWith(true);

    const control = r.root.findByType(Switch);
    expect(control.props.testID).toBe('lock-switch');
    expect(control.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(control.props.trackColor.false).toBe(lightColors.textMuted);
  });

  it('can be disabled', async () => {
    const r = await render(
      <ListRow title="Export" onPress={jest.fn()} disabled testID="row" />,
    );
    const row = pressable(r, 'row');
    expect(row.props.disabled).toBe(true);
    expect(row.props.accessibilityState).toEqual({ disabled: true });
  });

  it('pads itself only inside a grouped surface', async () => {
    const loose = await render(<ListRow title="Loose" testID="row" />);
    const grouped = await render(
      <ListGroupItem first last>
        <ListRow title="Grouped" testID="row" />
      </ListGroupItem>,
    );
    const pad = (r: ReactTestRenderer.ReactTestRenderer) =>
      StyleSheet.flatten(
        r.root.find(n => n.props.testID === 'row' && n.type === View).props
          .style,
      ).paddingHorizontal;
    expect(pad(loose)).toBeUndefined();
    expect(pad(grouped)).toBeGreaterThan(0);
  });
});

describe('ListSection', () => {
  it('announces its title as a header and shows a footer', async () => {
    const r = await render(
      <ListSection
        title="Your data"
        footer="Stays on this phone."
        footerTestID="foot"
      >
        <ListRow title="Export" />
      </ListSection>,
    );
    const header = r.root.find(
      n =>
        n.props.accessibilityRole === 'header' &&
        n.props.children === 'Your data' &&
        typeof n.type !== 'string',
    );
    expect(header.props.tone).toBe('textMuted');
    expect(
      r.root.findAll(n => n.props.testID === 'foot').length,
    ).toBeGreaterThan(0);
  });

  it('separates rows with hairlines inset past the icon tile', async () => {
    const r = await render(
      <ListSection title="Money">
        <ListRow icon="wallet" title="Accounts" />
        <ListRow icon="receipt" title="Bills" />
        <ListRow title="No icon" />
        <ListRow title="Last" />
      </ListSection>,
    );
    const hairlines = r.root
      .findAll(
        n =>
          n.type === View &&
          StyleSheet.flatten(n.props.style)?.height ===
            StyleSheet.hairlineWidth,
      )
      .map(n => StyleSheet.flatten(n.props.style).marginLeft);
    // Three separators: after two icon rows (deep inset), then a text row.
    expect(hairlines).toHaveLength(3);
    expect(hairlines[0]).toBe(hairlines[1]);
    expect(hairlines[2]).toBeLessThan(hairlines[0]);
  });
});

describe('categoryIcon', () => {
  it('gives every category an icon that exists', () => {
    for (const id of [
      'food',
      'groceries',
      'transport',
      'shopping',
      'bills',
      'rent',
      'entertainment',
      'health',
      'other',
    ] as const) {
      expect(iconPaths[categoryIcon(id)]).toBeDefined();
    }
  });
});

describe('Chip (Pocket)', () => {
  it('shows an icon and a solid selected state', async () => {
    const r = await render(
      <Chip label="Food & dining" icon="coffee" selected onPress={jest.fn()} />,
    );
    expect(r.root.findByType(Icon).props).toMatchObject({
      name: 'coffee',
      tone: 'onAccent',
    });
    const pill = r.root.find(
      n => n.props.accessibilityRole === 'radio' && n.type === View,
    );
    expect(StyleSheet.flatten(pill.props.style).backgroundColor).toBe(
      lightColors.accent,
    );
  });
});

describe('Button compact', () => {
  it('sizes to its label but keeps a 48pt target', async () => {
    const r = await render(
      <Button compact label="Mark paid" onPress={jest.fn()} testID="b" />,
    );
    const host = r.root.find(n => n.props.testID === 'b' && n.type === View);
    const style = StyleSheet.flatten(host.props.style);
    expect(style.alignSelf).toBe('flex-start');
    expect(style.minHeight).toBe(48);
  });
});
