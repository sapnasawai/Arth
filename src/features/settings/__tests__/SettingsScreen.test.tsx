/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { ThemeProvider } from '../../../ui';
import { SettingsView } from '../screens/SettingsScreen';

async function mount(
  capture: {
    supported: boolean;
    granted: boolean;
    pending: number;
  },
  lockEnabled = false,
) {
  const handlers = {
    onSetUpCapture: jest.fn(),
    onReviewCaptures: jest.fn(),
    onOpenAccessSettings: jest.fn(),
    onExport: jest.fn(),
    onDeleteAll: jest.fn(),
    onToggleLock: jest.fn(),
  };
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">
        <SettingsView
          capture={capture}
          lockEnabled={lockEnabled}
          {...handlers}
        />
      </ThemeProvider>,
    );
  });
  const has = (id: string) =>
    r.root.findAll(n => n.props.testID === id).length > 0;
  const pressId = (id: string) =>
    ReactTestRenderer.act(async () =>
      r.root
        .find(
          n => n.props.testID === id && typeof n.props.onPress === 'function',
        )
        .props.onPress(),
    );
  return { r, has, pressId, handlers };
}

describe('SettingsView — automatic capture', () => {
  it('explains that iPhone has no equivalent', async () => {
    const { has } = await mount({
      supported: false,
      granted: false,
      pending: 0,
    });
    expect(has('capture-unsupported')).toBe(true);
    expect(has('capture-set-up')).toBe(false);
  });

  it('offers setup when access is off', async () => {
    const { has, pressId, handlers } = await mount({
      supported: true,
      granted: false,
      pending: 0,
    });
    expect(has('capture-off')).toBe(true);
    await pressId('capture-set-up');
    expect(handlers.onSetUpCapture).toHaveBeenCalled();
  });

  it('offers review and turning off when access is on', async () => {
    const { r, has, pressId, handlers } = await mount({
      supported: true,
      granted: true,
      pending: 3,
    });
    expect(has('capture-on')).toBe(true);
    const review = r.root.find(
      n =>
        n.props.accessibilityLabel === 'Review captured payments, 3 waiting' &&
        n.props.onPress,
    );
    await ReactTestRenderer.act(async () => review.props.onPress());
    expect(handlers.onReviewCaptures).toHaveBeenCalled();
    await pressId('capture-turn-off');
    expect(handlers.onOpenAccessSettings).toHaveBeenCalled();
  });
});

describe('SettingsView — your data', () => {
  it('offers export and delete-all on every platform', async () => {
    const { pressId, handlers } = await mount({
      supported: false,
      granted: false,
      pending: 0,
    });
    await pressId('export-data');
    expect(handlers.onExport).toHaveBeenCalled();
    await pressId('delete-all-data');
    expect(handlers.onDeleteAll).toHaveBeenCalled();
  });
});

describe('SettingsView — app lock', () => {
  it('offers to turn the lock on, and off when it is on', async () => {
    const off = await mount({ supported: true, granted: false, pending: 0 });
    expect(off.has('lock-off')).toBe(true);
    await off.pressId('toggle-lock');
    expect(off.handlers.onToggleLock).toHaveBeenCalled();
    const on = await mount(
      { supported: true, granted: false, pending: 0 },
      true,
    );
    expect(on.has('lock-on')).toBe(true);
  });
});
