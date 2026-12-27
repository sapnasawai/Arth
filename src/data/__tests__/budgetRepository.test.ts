import { migrate } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import { createBudgetRepository } from '../repositories/budgetRepository';
import { createNodeSqliteDatabase } from '../testing/nodeSqliteDatabase';

async function setup() {
  const db: SqlDatabase = createNodeSqliteDatabase();
  await migrate(db);
  return { db, repo: createBudgetRepository(async () => db) };
}

describe('budgetRepository', () => {
  it('starts with no budget and no limits', async () => {
    const { repo } = await setup();
    expect(await repo.getBudgetData()).toMatchObject({
      monthlyBudget: null,
      categoryLimits: {},
    });
  });

  it('sets, changes and removes the monthly budget', async () => {
    const { repo } = await setup();
    await repo.setMonthlyBudget(40_000_00);
    expect((await repo.getBudgetData()).monthlyBudget).toBe(40_000_00);
    await repo.setMonthlyBudget(45_000_00);
    expect((await repo.getBudgetData()).monthlyBudget).toBe(45_000_00);
    await repo.setMonthlyBudget(null);
    expect((await repo.getBudgetData()).monthlyBudget).toBeNull();
  });

  it('sets, changes and removes category limits', async () => {
    const { repo } = await setup();
    await repo.setCategoryLimit('food', 5_000_00);
    await repo.setCategoryLimit('transport', 1_000_00);
    await repo.setCategoryLimit('food', 6_000_00);
    expect((await repo.getBudgetData()).categoryLimits).toEqual({
      food: 6_000_00,
      transport: 1_000_00,
    });
    await repo.setCategoryLimit('food', null);
    expect((await repo.getBudgetData()).categoryLimits).toEqual({
      transport: 1_000_00,
    });
  });

  it.each([0, -100, 10.5, 1_00_00_000_01])(
    'rejects the amount %p',
    async amount => {
      const { repo } = await setup();
      await expect(repo.setMonthlyBudget(amount)).rejects.toThrow();
      await expect(repo.setCategoryLimit('food', amount)).rejects.toThrow();
    },
  );

  it('rejects an unknown category', async () => {
    const { repo } = await setup();
    await expect(
      repo.setCategoryLimit('crypto' as never, 100_00),
    ).rejects.toThrow('Unknown category');
  });

  it('ignores corrupt stored values instead of trusting them', async () => {
    const { db, repo } = await setup();
    await db.execute(
      "INSERT INTO settings (key, value) VALUES ('monthly_budget_paise', 'abc')",
    );
    await db.execute("INSERT INTO category_budgets VALUES ('crypto', 500)");
    expect(await repo.getBudgetData()).toMatchObject({
      monthlyBudget: null,
      categoryLimits: {},
    });
  });
});
