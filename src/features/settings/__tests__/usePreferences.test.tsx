/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { StyleSheet, Text as RNText } from 'react-native';
import { migrate } from '../../../data/db/migrations';
import { createDataRepository } from '../../../data/repositories/dataRepository';
import {
  createPreferencesRepository,
  type PreferencesRepository,
} from '../../../data/repositories/preferencesRepository';
import { createNodeSqliteDatabase } from '../../../data/testing/nodeSqliteDatabase';
import { ThemeProvider, useAppTheme } from '../../../ui';
import { AppLockGate } from '../../lock/AppLockGate';
import { darkColors, lightColors } from '../../../ui/theme/tokens';
import {
  PreferencesProvider,
  usePreferences,
  type PreferencesContextValue,
} from '../hooks/usePreferences';

async function realRepositories() {
  const db = createNodeSqliteDatabase();
  await migrate(db);
  const getDb = async () => db;
  return {
    prefs: createPreferencesRepository(getDb),
    data: createDataRepository(getDb),
  };
}

/** Wires the preference into ThemeProvider the same way App.tsx does. */
function Themed({ children = <Probe /> }: { children?: React.ReactNode }) {
  const { preferences } = usePreferences();
  const { theme } = preferences;
  return (
    <ThemeProvider scheme={theme === 'system' ? undefined : theme}>
      {children}
    </ThemeProvider>
  );
}

let latest!: PreferencesContextValue;
function Probe() {
  latest = usePreferences();
  const { colors } = useAppTheme();
  return <RNText testID="probe">{colors.background}</RNText>;
}

async function mount(repository: PreferencesRepository) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <PreferencesProvider repository={repository}>
        <Themed />
      </PreferencesProvider>,
    );
  });
  const background = () =>
    r.root.findByProps({ testID: 'probe' }).props.children;
  return { r, background };
}

describe('PreferencesProvider', () => {
  it('loads the stored theme and applies it', async () => {
    const { prefs } = await realRepositories();
    await prefs.setTheme('dark');
    const { background } = await mount(prefs);
    expect(latest.loaded).toBe(true);
    expect(latest.preferences.theme).toBe('dark');
    expect(background()).toBe(darkColors.background);
  });

  it('applies a change immediately and stores it', async () => {
    const { prefs } = await realRepositories();
    const { background } = await mount(prefs);
    // The Jest renderer reports a light system scheme.
    expect(background()).toBe(lightColors.background);

    await ReactTestRenderer.act(() => latest.setTheme('dark'));
    expect(background()).toBe(darkColors.background);
    expect((await prefs.getPreferences()).theme).toBe('dark');

    await ReactTestRenderer.act(() => latest.setHideAmounts(true));
    expect(latest.preferences.hideAmounts).toBe(true);
    expect((await prefs.getPreferences()).hideAmounts).toBe(true);
  });

  it('reverts when saving fails', async () => {
    const { prefs } = await realRepositories();
    const failing: PreferencesRepository = {
      ...prefs,
      setTheme: () => Promise.reject(new Error('disk full')),
    };
    const { background } = await mount(failing);
    await ReactTestRenderer.act(async () => {
      await expect(latest.setTheme('dark')).rejects.toThrow('disk full');
    });
    expect(latest.preferences.theme).toBe('system');
    expect(background()).toBe(lightColors.background);
  });

  it("starts with the defaults when storage can't be read", async () => {
    const { prefs } = await realRepositories();
    await mount({
      ...prefs,
      getPreferences: () => Promise.reject(new Error('locked')),
    });
    expect(latest.loaded).toBe(true);
    // Fails closed: the user may have chosen to hide amounts.
    expect(latest.preferences).toEqual({ theme: 'system', hideAmounts: true });
  });

  it('renders straight away, amounts hidden, while storage is stuck', async () => {
    const { prefs } = await realRepositories();
    const { background } = await mount({
      ...prefs,
      getPreferences: () => new Promise(() => {}), // never settles
    });
    expect(background()).toBe(lightColors.background);
    expect(latest.loaded).toBe(false);
    expect(latest.preferences).toEqual({ theme: 'system', hideAmounts: true });
  });

  it("doesn't let a failed save undo a newer choice", async () => {
    const { prefs } = await realRepositories();
    let failDark!: () => void;
    const repository: PreferencesRepository = {
      ...prefs,
      setTheme: theme =>
        theme === 'dark'
          ? new Promise((_, reject) => {
              failDark = () => reject(new Error('disk full'));
            })
          : prefs.setTheme(theme),
    };
    await mount(repository);
    let darkSave!: Promise<void>;
    await ReactTestRenderer.act(async () => {
      darkSave = latest.setTheme('dark');
      await latest.setTheme('light');
    });
    await ReactTestRenderer.act(async () => {
      failDark();
      await expect(darkSave).rejects.toThrow('disk full');
    });
    expect(latest.preferences.theme).toBe('light');
  });

  it('returns to the defaults after "Delete all data" and a reload', async () => {
    const { prefs, data } = await realRepositories();
    await prefs.setTheme('dark');
    await prefs.setHideAmounts(true);
    const { background } = await mount(prefs);
    expect(background()).toBe(darkColors.background);

    await data.deleteAllData();
    await ReactTestRenderer.act(() => latest.reload());
    expect(latest.preferences).toEqual({ theme: 'system', hideAmounts: false });
    expect(background()).toBe(lightColors.background);
  });
});

describe('lock screen', () => {
  it('uses the chosen theme', async () => {
    const { prefs } = await realRepositories();
    await prefs.setTheme('dark');
    const lock = {
      isEnabled: async () => true,
      unlock: async () => false, // stays on the lock screen
    };
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = ReactTestRenderer.create(
        <PreferencesProvider repository={prefs}>
          <Themed>
            <AppLockGate lock={lock}>
              <RNText>Test balance</RNText>
            </AppLockGate>
          </Themed>
        </PreferencesProvider>,
      );
    });
    const cover = r.root.find(
      n => n.props.testID === 'lock-screen' && typeof n.type === 'string',
    );
    expect(StyleSheet.flatten(cover.props.style).backgroundColor).toBe(
      darkColors.background,
    );
  });
});
