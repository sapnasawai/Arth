import {
  budgetProgress,
  categoryBudgetRows,
  totalCategoryLimits,
} from '../budgets';

describe('budgetProgress', () => {
  it('is under the limit below 80%', () => {
    expect(budgetProgress(3_000_00, 5_000_00)).toEqual({
      limit: 5_000_00,
      spent: 3_000_00,
      billsDue: 0,
      remaining: 2_000_00,
      fraction: 0.6,
      status: 'under',
    });
  });

  it('warns from 80% up to the limit itself', () => {
    expect(budgetProgress(4_000_00, 5_000_00).status).toBe('near');
    expect(budgetProgress(5_000_00, 5_000_00)).toMatchObject({
      remaining: 0,
      status: 'near',
    });
  });

  it('is over past the limit, with negative remaining', () => {
    expect(budgetProgress(5_000_01, 5_000_00)).toMatchObject({
      remaining: -1,
      status: 'over',
    });
  });

  it('treats net refunds (negative spend) as nothing used', () => {
    expect(budgetProgress(-200_00, 1_000_00)).toMatchObject({
      remaining: 1_200_00,
      fraction: 0,
      status: 'under',
    });
  });

  it('has no status without a limit', () => {
    expect(budgetProgress(100_00, null)).toEqual({
      limit: null,
      spent: 100_00,
      billsDue: 0,
      remaining: null,
      fraction: null,
      status: 'none',
    });
  });

  it('rejects a zero or fractional-paise limit', () => {
    expect(() => budgetProgress(0, 0)).toThrow(RangeError);
    expect(() => budgetProgress(0, 10.5)).toThrow();
  });
});

describe('budgetProgress with bills due', () => {
  it('counts bills still due against the limit', () => {
    // Rent limit ₹18,000, nothing paid yet, ₹18,000 bill due: nothing is left.
    expect(budgetProgress(0, 18_000_00, 18_000_00)).toMatchObject({
      billsDue: 18_000_00,
      remaining: 0,
      fraction: 1,
      status: 'near',
    });
  });

  it('rejects negative bills due', () => {
    expect(() => budgetProgress(0, 100_00, -1)).toThrow(RangeError);
  });
});

describe('categoryBudgetRows', () => {
  it('puts bills due in their own category', () => {
    const rows = categoryBudgetRows(
      { rent: 18_000_00 },
      [],
      [
        { categoryId: 'rent', amount: 18_000_00 },
        { categoryId: 'bills', amount: 500_00 },
        { categoryId: 'bills', amount: 300_00 },
      ],
    );
    expect(rows.find(r => r.categoryId === 'rent')).toMatchObject({
      remaining: 0,
      billsDue: 18_000_00,
    });
    expect(rows.find(r => r.categoryId === 'bills')).toMatchObject({
      billsDue: 800_00,
      status: 'none',
    });
  });

  it('lists every category: limited ones first by use, then the rest by spend', () => {
    const rows = categoryBudgetRows({ food: 5_000_00, transport: 1_000_00 }, [
      { categoryId: 'shopping', amount: 2_000_00 },
      { categoryId: 'food', amount: 2_500_00 },
      { categoryId: 'transport', amount: 900_00 },
      { categoryId: 'health', amount: 100_00 },
    ]);
    expect(rows).toHaveLength(9);
    expect(rows.slice(0, 4).map(r => r.categoryId)).toEqual([
      'transport', // 90% used
      'food', // 50% used
      'shopping',
      'health',
    ]);
    expect(rows.find(r => r.categoryId === 'rent')).toMatchObject({
      spent: 0,
      status: 'none',
    });
  });
});

describe('totalCategoryLimits', () => {
  it('adds the limits that are set', () => {
    expect(totalCategoryLimits({ food: 5_000_00, rent: 18_000_00 })).toBe(
      23_000_00,
    );
    expect(totalCategoryLimits({})).toBe(0);
  });
});
