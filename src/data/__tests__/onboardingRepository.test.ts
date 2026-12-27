import { migrate } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import { createAccountRepository } from '../repositories/accountRepository';
import { createDataRepository } from '../repositories/dataRepository';
import {
  SETTING_ONBOARDING_DONE,
  createOnboardingRepository,
  parseOnboardingDone,
} from '../repositories/onboardingRepository';
import { setSetting } from '../repositories/rows';
import { createNodeSqliteDatabase } from '../testing/nodeSqliteDatabase';

async function setup() {
  const db: SqlDatabase = createNodeSqliteDatabase();
  await db.execute('PRAGMA foreign_keys = ON');
  await migrate(db);
  const getDb = async () => db;
  return {
    db,
    onboarding: createOnboardingRepository(getDb),
    accounts: createAccountRepository(getDb),
    data: createDataRepository(getDb),
  };
}

describe('onboardingRepository', () => {
  it('reports no accounts and not done on an empty database', async () => {
    const { onboarding } = await setup();
    expect(await onboarding.getFirstRunFacts()).toEqual({
      accountCount: 0,
      onboardingDone: false,
    });
  });

  it('counts accounts and remembers that onboarding was finished', async () => {
    const { onboarding, accounts } = await setup();
    await accounts.addAccount({ name: 'Test Bank', kind: 'bank', balance: 0 });
    await onboarding.markOnboardingDone();
    await onboarding.markOnboardingDone(); // idempotent
    expect(await onboarding.getFirstRunFacts()).toEqual({
      accountCount: 1,
      onboardingDone: true,
    });
  });

  it('treats anything but the exact stored value as not done', async () => {
    const { db, onboarding } = await setup();
    await setSetting(db, SETTING_ONBOARDING_DONE, 'yes');
    expect((await onboarding.getFirstRunFacts()).onboardingDone).toBe(false);
    expect(parseOnboardingDone('1')).toBe(true);
    expect(parseOnboardingDone(1)).toBe(false);
    expect(parseOnboardingDone(null)).toBe(false);
  });

  it('"Delete all data" brings first run back', async () => {
    const { onboarding, accounts, data } = await setup();
    await accounts.addAccount({ name: 'Cash', kind: 'cash', balance: 50000 });
    await onboarding.markOnboardingDone();
    await data.deleteAllData();
    expect(await onboarding.getFirstRunFacts()).toEqual({
      accountCount: 0,
      onboardingDone: false,
    });
  });
});
