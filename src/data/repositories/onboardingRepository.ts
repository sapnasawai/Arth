import type { SqlDatabase } from '../db/SqlDatabase';
import { setSetting } from './rows';

/** What the app needs to know to decide whether to show first-run onboarding. */
export interface FirstRunFacts {
  accountCount: number;
  /** The user finished onboarding at least once since the last "Delete all data". */
  onboardingDone: boolean;
}

export interface OnboardingRepository {
  getFirstRunFacts(): Promise<FirstRunFacts>;
  markOnboardingDone(): Promise<void>;
}

// A row in the key-value `settings` table (migration 1). "Delete all data"
// empties that table, so onboarding comes back with everything else.
export const SETTING_ONBOARDING_DONE = 'onboarding_done';

/** Storage is a boundary: only the exact value we write counts as done. */
export function parseOnboardingDone(value: unknown): boolean {
  return value === '1';
}

export function createOnboardingRepository(
  getDb: () => Promise<SqlDatabase>,
): OnboardingRepository {
  return {
    async getFirstRunFacts() {
      const db = await getDb();
      const { rows } = await db.execute(
        `SELECT (SELECT COUNT(*) FROM accounts) AS account_count,
                (SELECT value FROM settings WHERE key = ?) AS done`,
        [SETTING_ONBOARDING_DONE],
      );
      return {
        accountCount: Number(rows[0]?.account_count ?? 0),
        onboardingDone: parseOnboardingDone(rows[0]?.done),
      };
    },

    async markOnboardingDone() {
      const db = await getDb();
      await setSetting(db, SETTING_ONBOARDING_DONE, '1');
    },
  };
}
