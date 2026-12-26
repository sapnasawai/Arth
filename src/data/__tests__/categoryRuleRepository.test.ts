import { MIGRATIONS, migrate } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import { seedDevDataIfEmpty } from '../dev/seedDevData';
import { createCategoryRuleRepository } from '../repositories/categoryRuleRepository';
import { createDataRepository } from '../repositories/dataRepository';
import { createNodeSqliteDatabase } from '../testing/nodeSqliteDatabase';

const NOW = '2026-12-27T08:30:00Z';
const LATER = '2026-12-28T09:00:00Z';

async function setup() {
  const db: SqlDatabase = createNodeSqliteDatabase();
  await db.execute('PRAGMA foreign_keys = ON');
  await migrate(db);
  let clock = NOW;
  const rules = createCategoryRuleRepository(
    async () => db,
    () => clock,
  );
  return {
    db,
    rules,
    setClock: (at: string) => {
      clock = at;
    },
  };
}

const rawRows = async (db: SqlDatabase) =>
  (await db.execute('SELECT * FROM category_rules ORDER BY merchant_key')).rows;

describe('migration 5: category_rules', () => {
  it('creates the table with its constraints', async () => {
    const { db } = await setup();
    await db.execute(
      `INSERT INTO category_rules VALUES ('test cafe', 'Test Cafe', 'food', ?, ?)`,
      [NOW, NOW],
    );
    // Duplicate key, empty key, over-long key and missing name are refused.
    await expect(
      db.execute(
        `INSERT INTO category_rules VALUES ('test cafe', 'Test Cafe', 'food', ?, ?)`,
        [NOW, NOW],
      ),
    ).rejects.toThrow();
    await expect(
      db.execute(
        `INSERT INTO category_rules VALUES ('', 'Test', 'food', ?, ?)`,
        [NOW, NOW],
      ),
    ).rejects.toThrow();
    await expect(
      db.execute(
        `INSERT INTO category_rules VALUES (?, 'Test', 'food', ?, ?)`,
        ['x'.repeat(101), NOW, NOW],
      ),
    ).rejects.toThrow();
    await expect(
      db.execute(
        `INSERT INTO category_rules VALUES ('test mart', NULL, 'food', ?, ?)`,
        [NOW, NOW],
      ),
    ).rejects.toThrow();
  });

  it('upgrades a version-4 database without touching existing data', async () => {
    const db = createNodeSqliteDatabase();
    await db.execute('PRAGMA foreign_keys = ON');
    // Build the schema as it was before migration 5, with data in it.
    for (const [index, statements] of MIGRATIONS.slice(0, 4).entries()) {
      for (const statement of statements) {
        await db.execute(statement);
      }
      await db.execute(`PRAGMA user_version = ${index + 1}`);
    }
    await seedDevDataIfEmpty(db, NOW);
    const before = Number(
      (await db.execute('SELECT COUNT(*) AS n FROM transactions')).rows[0].n,
    );

    expect(await migrate(db)).toBe(MIGRATIONS.length);
    expect(
      Number((await db.execute('PRAGMA user_version')).rows[0].user_version),
    ).toBe(MIGRATIONS.length);
    expect(await rawRows(db)).toEqual([]);
    expect(
      Number(
        (await db.execute('SELECT COUNT(*) AS n FROM transactions')).rows[0].n,
      ),
    ).toBe(before);
  });
});

describe('categoryRuleRepository', () => {
  it('starts empty', async () => {
    const { rules } = await setup();
    expect(await rules.listRules()).toEqual([]);
    expect(await rules.findFor('Test Cafe')).toBeNull();
  });

  it('stores a rule under the normalised merchant and finds it', async () => {
    const { db, rules } = await setup();
    const saved = await rules.upsertRule('  Test   Cafe ', 'food');
    expect(saved).toEqual({
      merchantKey: 'test cafe',
      merchantName: 'Test Cafe',
      categoryId: 'food',
    });
    expect(await rules.findFor('TEST CAFE.')).toBe('food');
    expect(await rules.findFor('Test Caf')).toBeNull();
    expect(await rawRows(db)).toEqual([
      {
        merchant_key: 'test cafe',
        merchant_name: 'Test Cafe',
        category_id: 'food',
        created_at: NOW,
        updated_at: NOW,
      },
    ]);
  });

  it('replaces the rule for the same merchant, keeping when it was created', async () => {
    const { db, rules, setClock } = await setup();
    await rules.upsertRule('Test Mart', 'groceries');
    setClock(LATER);
    await rules.upsertRule('TEST MART PVT LTD', 'health');

    expect(await rules.listRules()).toEqual([
      {
        merchantKey: 'test mart',
        merchantName: 'TEST MART PVT LTD',
        categoryId: 'health',
      },
    ]);
    const [row] = await rawRows(db);
    expect(row.created_at).toBe(NOW);
    expect(row.updated_at).toBe(LATER);
  });

  it('lists rules alphabetically, Devanagari included', async () => {
    const { rules } = await setup();
    await rules.upsertRule('Test Mart', 'groceries');
    await rules.upsertRule('चाय वाला', 'food');
    await rules.upsertRule('Test Cafe', 'food');
    expect((await rules.listRules()).map(r => r.merchantName)).toEqual([
      'Test Cafe',
      'Test Mart',
      'चाय वाला',
    ]);
    expect(await rules.findFor(' चाय  वाला ')).toBe('food');
  });

  it('deletes a rule by its key', async () => {
    const { rules } = await setup();
    await rules.upsertRule('Test Cafe', 'food');
    await rules.upsertRule('Test Mart', 'groceries');
    await rules.deleteRule('test cafe');
    expect((await rules.listRules()).map(r => r.merchantKey)).toEqual([
      'test mart',
    ]);
    // Deleting a missing rule is harmless.
    await rules.deleteRule('test cafe');
  });

  it('refuses a rule without a usable merchant or with an unknown category', async () => {
    const { rules } = await setup();
    await expect(rules.upsertRule('   ', 'food')).rejects.toThrow(RangeError);
    await expect(rules.upsertRule('?!', 'food')).rejects.toThrow(RangeError);
    await expect(
      rules.upsertRule('Test Cafe', 'snacks' as never),
    ).rejects.toThrow(RangeError);
    expect(await rules.listRules()).toEqual([]);
  });

  it('stores stacked company forms under a key that reads back (M1)', async () => {
    const { rules } = await setup();
    const saved = await rules.upsertRule('Test Mart Pvt Limited', 'groceries');
    expect(saved.merchantKey).toBe('test mart');
    expect(await rules.listRules()).toHaveLength(1);
    expect(await rules.findFor('Test Mart Pvt Limited')).toBe('groceries');
  });

  it('refuses a key that is not a fixed point of the normaliser', async () => {
    const core = jest.requireActual('../../core/categoryRules');
    const spy = jest
      .spyOn(core, 'normaliseMerchant')
      .mockImplementationOnce(() => 'test mart pvt');
    const { rules } = await setup();
    await expect(rules.upsertRule('Test Mart', 'food')).rejects.toThrow(
      RangeError,
    );
    spy.mockRestore();
    expect(await rules.listRules()).toEqual([]);
  });

  it('caps very long merchant names to fit the table', async () => {
    const { rules } = await setup();
    const saved = await rules.upsertRule('Test Cafe '.repeat(30), 'food');
    expect(saved.merchantKey.length).toBeLessThanOrEqual(100);
    expect(saved.merchantName.length).toBeLessThanOrEqual(60);
    expect(await rules.findFor('Test Cafe '.repeat(30))).toBe('food');
  });

  it('skips stored rows that fail validation instead of failing the list', async () => {
    const { db, rules } = await setup();
    await rules.upsertRule('Test Cafe', 'food');
    await db.execute(
      `INSERT INTO category_rules VALUES ('test mart', 'Test Mart', 'snacks', ?, ?)`,
      [NOW, NOW],
    );
    await db.execute(
      `INSERT INTO category_rules VALUES ('Not Normalised', 'Test', 'food', ?, ?)`,
      [NOW, NOW],
    );
    expect((await rules.listRules()).map(r => r.merchantKey)).toEqual([
      'test cafe',
    ]);
    expect(await rules.findFor('Test Mart')).toBeNull();
  });

  it('is cleared by "Delete all data"', async () => {
    const { db, rules } = await setup();
    await seedDevDataIfEmpty(db, NOW);
    await rules.upsertRule('Test Cafe', 'food');
    await createDataRepository(async () => db).deleteAllData();
    expect(await rawRows(db)).toEqual([]);
    expect(await rules.listRules()).toEqual([]);
  });
});
