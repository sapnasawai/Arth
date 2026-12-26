import { migrate } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import { createDataRepository } from '../repositories/dataRepository';
import {
  DEFAULT_PREFERENCES,
  SETTING_HIDE_AMOUNTS,
  SETTING_THEME,
  createPreferencesRepository,
  parseThemePreference,
  type ThemePreference,
} from '../repositories/preferencesRepository';
import { createNodeSqliteDatabase } from '../testing/nodeSqliteDatabase';

async function setup() {
  const db: SqlDatabase = createNodeSqliteDatabase();
  await db.execute('PRAGMA foreign_keys = ON');
  await migrate(db);
  const getDb = async () => db;
  return {
    db,
    prefs: createPreferencesRepository(getDb),
    data: createDataRepository(getDb),
  };
}

describe('preferencesRepository', () => {
  it('returns the defaults when nothing is stored', async () => {
    const { prefs } = await setup();
    expect(await prefs.getPreferences()).toEqual(DEFAULT_PREFERENCES);
    expect(DEFAULT_PREFERENCES).toEqual({
      theme: 'system',
      hideAmounts: false,
    });
  });

  it.each<ThemePreference>(['light', 'dark', 'system'])(
    'stores and reads back the %s theme',
    async theme => {
      const { prefs } = await setup();
      await prefs.setTheme(theme);
      expect((await prefs.getPreferences()).theme).toBe(theme);
    },
  );

  it('overwrites the previous choice instead of adding rows', async () => {
    const { db, prefs } = await setup();
    await prefs.setTheme('dark');
    await prefs.setTheme('light');
    const { rows } = await db.execute(
      'SELECT value FROM settings WHERE key = ?',
      [SETTING_THEME],
    );
    expect(rows).toEqual([{ value: 'light' }]);
  });

  it('remembers whether Home hides amounts', async () => {
    const { prefs } = await setup();
    await prefs.setHideAmounts(true);
    expect((await prefs.getPreferences()).hideAmounts).toBe(true);
    await prefs.setHideAmounts(false);
    expect((await prefs.getPreferences()).hideAmounts).toBe(false);
  });

  it('treats unknown stored values as the defaults', async () => {
    const { db, prefs } = await setup();
    await db.execute(
      'INSERT INTO settings (key, value) VALUES (?, ?), (?, ?)',
      [SETTING_THEME, 'purple', SETTING_HIDE_AMOUNTS, 'yes'],
    );
    expect(await prefs.getPreferences()).toEqual(DEFAULT_PREFERENCES);
  });

  it('refuses to store an unknown theme', async () => {
    const { prefs } = await setup();
    await expect(
      prefs.setTheme('sepia' as unknown as ThemePreference),
    ).rejects.toThrow(RangeError);
    expect((await prefs.getPreferences()).theme).toBe('system');
  });

  it('goes back to the defaults after "Delete all data"', async () => {
    const { prefs, data } = await setup();
    await prefs.setTheme('dark');
    await prefs.setHideAmounts(true);
    await data.deleteAllData();
    expect(await prefs.getPreferences()).toEqual(DEFAULT_PREFERENCES);
  });
});

describe('parseThemePreference', () => {
  it.each([
    ['light', 'light'],
    ['dark', 'dark'],
    ['system', 'system'],
    ['DARK', 'system'],
    ['', 'system'],
    [null, 'system'],
    [undefined, 'system'],
    [1, 'system'],
  ])('%p → %p', (input, expected) => {
    expect(parseThemePreference(input)).toBe(expected);
  });
});
