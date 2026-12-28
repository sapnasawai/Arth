/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import type { ThemePreference } from '../../../data/repositories/preferencesRepository';
import { ThemeProvider } from '../../../ui';
import { SettingsView } from '../screens/SettingsScreen';

async function mount(
  capture: {
    supported: boolean;
    granted: boolean;
    pending: number;
  },
  lockEnabled = false,
  prefs: { theme?: ThemePreference; hideAmounts?: boolean } = {},
) {
  const handlers = {
    onSetUpCapture: jest.fn(),
    onReviewCaptures: jest.fn(),
    onOpenAccessSettings: jest.fn(),
    onExport: jest.fn(),
    onDeleteAll: jest.fn(),
    onToggleLock: jest.fn(),
    onChangeTheme: jest.fn(),
    onChangeHideAmounts: jest.fn(),
    onOpenAccounts: jest.fn(),
    onOpenBills: jest.fn(),
    onOpenCategoryRules: jest.fn(),
  };
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">
        <SettingsView
          capture={capture}
          lockEnabled={lockEnabled}
          theme={prefs.theme ?? 'system'}
          hideAmounts={prefs.hideAmounts ?? false}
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
  it('shows Delete all data as a destructive action', async () => {
    const { r } = await mount(capture);
    const label = r.root.find(
      n =>
        typeof n.type !== 'string' &&
        n.props.children === 'Delete all data' &&
        n.props.tone !== undefined,
    );
    expect(label.props.tone).toBe('negative');
  });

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

  it('describes where data lives without claiming backup exclusion', async () => {
    // Backup exclusion is Android-only so far (SECURITY_BASELINE), so the
    // footer mustn't promise it on iOS.
    const { r } = await mount(capture);
    const footers = r.root.findAll(
      n =>
        typeof n.props.children === 'string' &&
        n.props.children.startsWith('Everything you enter'),
    );
    expect(footers[0].props.children).toBe(
      'Everything you enter stays on this phone, in an encrypted database that only this phone can read. Arth has no account, server or analytics.',
    );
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
    const row = on.r.root.find(
      n =>
        n.props.testID === 'toggle-lock' &&
        typeof n.props.onPress === 'function',
    );
    expect(row.props.accessibilityRole).toBe('switch');
    expect(row.props.accessibilityState.checked).toBe(true);
  });

  it('names the unlock methods of the platform (iOS in tests)', async () => {
    const { r } = await mount({ supported: true, granted: false, pending: 0 });
    const text = r.root
      .findAll(n => typeof n.props.children === 'string')
      .map(n => n.props.children as string)
      .join('\n');
    expect(text).toContain('Face ID, Touch ID or passcode');
    expect(text).not.toContain('face unlock');
  });
});

const capture = { supported: true, granted: false, pending: 0 };

describe('SettingsView — layout', () => {
  it('shows the sections in order', async () => {
    const { r } = await mount(capture);
    const headers = r.root
      .findAll(
        n =>
          n.props.accessibilityRole === 'header' &&
          typeof n.props.children === 'string' &&
          typeof n.type !== 'string',
      )
      .map(n => n.props.children);
    expect([...new Set(headers)]).toEqual([
      'Security',
      'Appearance',
      'Automatic capture',
      'Money',
      'Your data',
      'Privacy',
      'About',
    ]);
  });

  it('renders with capture unsupported and everything off', async () => {
    const { has } = await mount({
      supported: false,
      granted: false,
      pending: 0,
    });
    for (const id of [
      'lock-off',
      'theme-system',
      'capture-unsupported',
      'open-accounts',
      'export-data',
      'hide-amounts-default',
      'about-version',
    ]) {
      expect(has(id)).toBe(true);
    }
  });

  it('opens Accounts, Bills and Category rules', async () => {
    const { pressId, handlers } = await mount(capture);
    await pressId('open-accounts');
    expect(handlers.onOpenAccounts).toHaveBeenCalled();
    await pressId('open-bills');
    expect(handlers.onOpenBills).toHaveBeenCalled();
    await pressId('open-category-rules');
    expect(handlers.onOpenCategoryRules).toHaveBeenCalled();
  });

  it('shows the app version', async () => {
    const { r } = await mount(capture);
    const about = r.root.find(
      n => n.props.testID === 'about-version' && n.props.accessibilityLabel,
    );
    expect(about.props.accessibilityLabel).toMatch(
      /^Arth, version \d+\.\d+, build \d+$/,
    );
  });
});

describe('SettingsView — appearance', () => {
  const option = (r: ReactTestRenderer.ReactTestRenderer, value: string) =>
    r.root.find(
      n =>
        n.props.testID === `theme-${value}` &&
        n.props.accessibilityRole === 'radio' &&
        typeof n.props.onPress === 'function',
    );

  it('marks the current theme as the selected radio option', async () => {
    const { r } = await mount(capture, false, { theme: 'dark' });
    expect(option(r, 'dark').props.accessibilityState.selected).toBe(true);
    expect(option(r, 'system').props.accessibilityState.selected).toBe(false);
    expect(option(r, 'light').props.accessibilityState.selected).toBe(false);
  });

  it('reports the chosen theme', async () => {
    const { pressId, handlers } = await mount(capture);
    await pressId('theme-light');
    expect(handlers.onChangeTheme).toHaveBeenCalledWith('light');
  });
});

describe('SettingsView — hide amounts on Home', () => {
  it('is one switch row that reflects and changes the preference', async () => {
    const { r, handlers } = await mount(capture, false, { hideAmounts: true });
    const row = r.root.find(
      n =>
        n.props.testID === 'hide-amounts-default' &&
        typeof n.props.onPress === 'function',
    );
    expect(row.props.accessibilityRole).toBe('switch');
    expect(row.props.accessibilityState.checked).toBe(true);
    await ReactTestRenderer.act(async () => row.props.onPress());
    expect(handlers.onChangeHideAmounts).toHaveBeenCalledWith(false);
  });

  it('also changes from the switch itself', async () => {
    const { r, handlers } = await mount(capture, false, { hideAmounts: false });
    const control = r.root.find(
      n =>
        n.props.testID === 'hide-amounts-default-switch' &&
        typeof n.props.onValueChange === 'function',
    );
    expect(control.props.value).toBe(false);
    await ReactTestRenderer.act(async () => control.props.onValueChange(true));
    expect(handlers.onChangeHideAmounts).toHaveBeenCalledWith(true);
  });
});
