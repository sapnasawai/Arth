/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Text as RNText, View } from 'react-native';
import { PocketArc, ThemeProvider } from '..';
import { pocketArcPath } from '../primitives/PocketArc';

const geometry = { size: 200, strokeWidth: 20 };

// Parses "M x y A r r 0 large sweep x y" so tests check geometry, not strings.
function parse(d: string) {
  const n = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  return {
    start: [n[0], n[1]],
    radius: n[2],
    largeArc: n[5],
    sweepFlag: n[6],
    end: [n[7], n[8]],
  };
}

describe('pocketArcPath', () => {
  // Centre 100, radius (200 - 20) / 2 = 90.
  const radius = 90;
  const at = (degrees: number) => {
    const r = (degrees * Math.PI) / 180;
    return [100 + radius * Math.cos(r), 100 + radius * Math.sin(r)];
  };

  it.each([0, -0.25, -5, NaN])('draws nothing for %p', fraction => {
    expect(pocketArcPath(fraction, geometry)).toBe('');
  });

  it('draws the full 270° arc, bottom-left to bottom-right, for 1', () => {
    const arc = parse(pocketArcPath(1, geometry));
    expect(arc.radius).toBe(radius);
    expect(arc.start[0]).toBeCloseTo(at(135)[0], 1);
    expect(arc.start[1]).toBeCloseTo(at(135)[1], 1);
    expect(arc.end[0]).toBeCloseTo(at(45)[0], 1);
    expect(arc.end[1]).toBeCloseTo(at(45)[1], 1);
    expect(arc.largeArc).toBe(1);
    expect(arc.sweepFlag).toBe(1);
  });

  it('caps values above 1 at the full arc', () => {
    expect(pocketArcPath(1.8, geometry)).toBe(pocketArcPath(1, geometry));
  });

  it('ends at the top centre for 0.5 (135° of sweep)', () => {
    const arc = parse(pocketArcPath(0.5, geometry));
    expect(arc.end[0]).toBeCloseTo(100, 1);
    expect(arc.end[1]).toBeCloseTo(10, 1);
    expect(arc.largeArc).toBe(0);
  });

  it('switches to the large-arc flag past 180° of sweep', () => {
    expect(parse(pocketArcPath(0.66, geometry)).largeArc).toBe(0);
    expect(parse(pocketArcPath(0.67, geometry)).largeArc).toBe(1);
  });

  it('keeps the stroke inside the box', () => {
    const arc = parse(pocketArcPath(1, { size: 100, strokeWidth: 10 }));
    expect(arc.radius).toBe(45);
  });
});

describe('PocketArc', () => {
  async function render(fraction: number, hidden = false) {
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = ReactTestRenderer.create(
        <ThemeProvider scheme="light">
          <PocketArc
            fraction={fraction}
            accessibilityLabel="Left to spend today"
            caption="left today"
            hidden={hidden}
            testID="pocket"
          >
            <RNText>₹420</RNText>
          </PocketArc>
        </ThemeProvider>,
      );
    });
    return r;
  }
  const root = (r: ReactTestRenderer.ReactTestRenderer) =>
    r.root.find(n => n.props.testID === 'pocket' && n.type === View);
  const caption = (r: ReactTestRenderer.ReactTestRenderer) =>
    r.root.find(n => n.props.testID === 'pocket-caption' && n.type === RNText)
      .props.children;

  it('is a progress bar that reports what is left', async () => {
    const r = await render(0.42);
    expect(root(r).props.accessibilityRole).toBe('progressbar');
    expect(root(r).props.accessibilityLabel).toBe('Left to spend today');
    expect(root(r).props.accessibilityValue).toEqual({
      min: 0,
      max: 100,
      now: 42,
      text: '42% left',
    });
    expect(caption(r)).toBe('left today');
  });

  it('renders the centre content', async () => {
    const r = await render(1);
    expect(
      r.root.findAllByType(RNText).some(t => t.props.children === '₹420'),
    ).toBe(true);
  });

  it('says "over the limit" in words, not just with an empty arc', async () => {
    const r = await render(-0.3);
    expect(caption(r)).toBe('Over today’s limit');
    expect(root(r).props.accessibilityValue).toEqual({
      text: 'Over today’s limit',
    });
  });

  it('reports no percentage while amounts are hidden', async () => {
    const r = await render(0.42, true);
    expect(root(r).props.accessibilityValue).toBeUndefined();
    // Over the limit is a state, not an amount, so it's still said.
    const over = await render(-0.3, true);
    expect(root(over).props.accessibilityValue).toEqual({
      text: 'Over today’s limit',
    });
  });

  it('treats an invalid fraction as empty, not over the limit', async () => {
    const r = await render(NaN);
    expect(caption(r)).toBe('left today');
    expect(root(r).props.accessibilityValue.now).toBe(0);
  });
});
