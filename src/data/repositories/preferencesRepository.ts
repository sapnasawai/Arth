import type { SqlDatabase } from '../db/SqlDatabase';
import { setSetting } from './rows';

/** `system` follows the phone's light/dark setting. */
export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_PREFERENCES: readonly ThemePreference[] = [
  'system',
  'light',
  'dark',
];

export interface Preferences {
  theme: ThemePreference;
  /** Home opens with amounts masked (its "Hide amounts" toggle starts on). */
  hideAmounts: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'system',
  hideAmounts: false,
};

export interface PreferencesRepository {
  getPreferences(): Promise<Preferences>;
  setTheme(theme: ThemePreference): Promise<void>;
  setHideAmounts(hide: boolean): Promise<void>;
}

// Rows in the key-value `settings` table (migration 1). "Delete all data"
// empties that table, so preferences return to the defaults with everything else.
export const SETTING_THEME = 'theme';
export const SETTING_HIDE_AMOUNTS = 'hide_amounts';

/** Storage is a boundary: anything unexpected falls back to the default. */
export function parseThemePreference(value: unknown): ThemePreference {
  return (THEME_PREFERENCES as readonly unknown[]).includes(value)
    ? (value as ThemePreference)
    : DEFAULT_PREFERENCES.theme;
}

/** Only the exact value we write counts as "on"; anything else is off. */
export function parseHideAmounts(value: unknown): boolean {
  return value === '1';
}

export function createPreferencesRepository(
  getDb: () => Promise<SqlDatabase>,
): PreferencesRepository {
  return {
    async getPreferences() {
      const db = await getDb();
      const { rows } = await db.execute(
        'SELECT key, value FROM settings WHERE key IN (?, ?)',
        [SETTING_THEME, SETTING_HIDE_AMOUNTS],
      );
      const stored = new Map(rows.map(r => [r.key, r.value]));
      return {
        theme: parseThemePreference(stored.get(SETTING_THEME)),
        hideAmounts: parseHideAmounts(stored.get(SETTING_HIDE_AMOUNTS)),
      };
    },

    async setTheme(theme) {
      // Checked here too: callers are typed, but the value ends up in storage.
      if (parseThemePreference(theme) !== theme) {
        throw new RangeError('Unknown theme');
      }
      const db = await getDb();
      await setSetting(db, SETTING_THEME, theme);
    },

    async setHideAmounts(hide) {
      const db = await getDb();
      await setSetting(db, SETTING_HIDE_AMOUNTS, hide ? '1' : '0');
    },
  };
}
