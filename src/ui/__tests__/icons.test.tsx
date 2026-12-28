/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Path } from 'react-native-svg';
import { Icon, ThemeProvider, type IconName } from '..';
import { iconPaths } from '../icons/iconPaths';
import { darkColors, lightColors } from '../theme/tokens';

async function render(element: React.ReactElement) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(element);
  });
  return r;
}

const svgOf = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.find(n => n.props.testID === 'icon' && n.props.viewBox !== undefined);

describe('Icon', () => {
  it.each(Object.keys(iconPaths) as IconName[])('draws %s', async name => {
    const r = await render(<Icon name={name} testID="icon" />);
    expect(r.root.findAllByType(Path)).toHaveLength(iconPaths[name].length);
  });

  it('is decorative (hidden from screen readers) without a label', async () => {
    const r = await render(<Icon name="bell" testID="icon" />);
    const svg = svgOf(r);
    expect(svg.props.accessible).toBe(false);
    expect(svg.props.accessibilityElementsHidden).toBe(true);
    expect(svg.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('is announced as an image when given a label', async () => {
    const r = await render(
      <Icon name="lock" accessibilityLabel="Locked" testID="icon" />,
    );
    const svg = svgOf(r);
    expect(svg.props.accessible).toBe(true);
    expect(svg.props.accessibilityRole).toBe('image');
    expect(svg.props.accessibilityLabel).toBe('Locked');
  });

  it('takes its colour from the theme', async () => {
    const light = await render(
      <ThemeProvider scheme="light">
        <Icon name="home" tone="accent" testID="icon" />
      </ThemeProvider>,
    );
    const dark = await render(
      <ThemeProvider scheme="dark">
        <Icon name="home" tone="accent" testID="icon" />
      </ThemeProvider>,
    );
    expect(svgOf(light).props.stroke).toBe(lightColors.accent);
    expect(svgOf(dark).props.stroke).toBe(darkColors.accent);
  });

  it('draws the selected state with a heavier stroke', async () => {
    const plain = await render(<Icon name="home" testID="icon" />);
    const selected = await render(<Icon name="home" selected testID="icon" />);
    expect(svgOf(selected).props.strokeWidth).toBeGreaterThan(
      svgOf(plain).props.strokeWidth,
    );
  });

  it('sizes from the scale', async () => {
    const r = await render(<Icon name="plus" size={16} testID="icon" />);
    expect(svgOf(r).props.width).toBe(16);
    expect(svgOf(r).props.height).toBe(16);
  });
});
