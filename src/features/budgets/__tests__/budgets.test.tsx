/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Alert, Text } from 'react-native';
import type { Transaction } from '../../../core/types';
import type { BudgetData } from '../../../data/repositories/budgetRepository';
import { ThemeProvider } from '../../../ui';
import { buildBudgetsModel } from '../model/buildBudgetsModel';
import { BudgetsView } from '../screens/BudgetsScreen';
import { EditBudgetView } from '../screens/EditBudgetScreen';

// 12 Dec 2026, 14:00 IST. Synthetic data only.
const NOW = '2026-12-12T08:30:00Z';

const spend = (
  id: string,
  amount: number,
  categoryId: 'food' | 'transport' | 'shopping',
  occurredAt = '2026-12-05T06:00:00Z',
): Transaction => ({
  id,
  accountId: 'cash',
  currency: 'INR',
  kind: 'expense',
  amount,
  categoryId,
  merchant: 'Test Merchant',
  occurredAt,
});

const DATA: BudgetData = {
  monthlyBudget: 30_000_00,
  categoryLimits: { food: 5_000_00, transport: 1_000_00 },
  transactions: [
    spend('a', 4_500_00, 'food'),
    spend('b', 1_200_00, 'transport'),
    spend('c', 2_000_00, 'shopping'),
    spend('old', 9_999_00, 'food', '2026-11-30T17:00:00Z'), // Nov in IST
  ],
  recurringBills: [
    {
      id: 'r1',
      name: 'Rent',
      amount: 18_000_00,
      dueDay: 20,
      categoryId: 'rent',
    },
    { id: 'r2', name: 'Phone', amount: 500_00, dueDay: 3, categoryId: 'bills' },
  ],
  // The phone bill was paid this month; rent is still due.
  billPayments: [
    {
      billId: 'r2',
      month: '2026-12',
      transactionId: 'phone',
      expected: 500_00,
      actual: 500_00,
    },
  ],
};

describe('buildBudgetsModel', () => {
  it('measures this IST month: spend plus bills still due, per category', () => {
    const model = buildBudgetsModel(DATA, NOW);
    expect(model.spentThisMonth).toBe(7_700_00);
    expect(model.upcomingBillsTotal).toBe(18_000_00); // phone bill already due
    expect(model.overall).toMatchObject({
      spent: 7_700_00,
      billsDue: 18_000_00,
      remaining: 4_300_00,
      status: 'near',
    });
    // The rent bill still due shows in the Rent row too, so rows and total agree.
    expect(model.categories.find(r => r.categoryId === 'rent')).toMatchObject({
      spent: 0,
      billsDue: 18_000_00,
    });
    expect(model.categories[0]).toMatchObject({
      categoryId: 'transport',
      remaining: -200_00,
      status: 'over',
    });
    expect(model.limitsExceedBudget).toBe(false);
  });

  it('has no overall progress without a budget, and flags limits above the budget', () => {
    expect(
      buildBudgetsModel({ ...DATA, monthlyBudget: null }, NOW).overall,
    ).toBeNull();
    expect(
      buildBudgetsModel({ ...DATA, monthlyBudget: 5_000_00 }, NOW)
        .limitsExceedBudget,
    ).toBe(true);
  });
});

async function mount(element: React.ReactElement) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">{element}</ThemeProvider>,
    );
  });
  const text = () =>
    r.root
      .findAllByType(Text)
      .map(t => [t.props.children].flat().join(''))
      .join('\n');
  const byTestId = (id: string) =>
    r.root.find(
      n =>
        n.props.testID === id &&
        (typeof n.props.onPress === 'function' ||
          typeof n.props.onChangeText === 'function'),
    );
  const act = (fn: () => unknown) =>
    ReactTestRenderer.act(async () => {
      fn();
    });
  return { r, text, byTestId, act };
}

describe('BudgetsView', () => {
  it('shows the overall budget, what is left and each category', async () => {
    const onEditCategory = jest.fn();
    const { text, byTestId, act } = await mount(
      <BudgetsView
        model={buildBudgetsModel(DATA, NOW)}
        onEditMonthly={jest.fn()}
        onEditCategory={onEditCategory}
      />,
    );
    expect(text()).toContain('₹30,000');
    expect(text()).toContain('₹7,700 spent · ₹18,000 in bills still due');
    expect(text()).toContain('₹4,300 left after bills');
    expect(text()).toContain('₹200 over');
    // Food is 90% used: "near" is said in words, not only by colour.
    expect(text()).toContain('₹500 left · nearly used');
    expect(text()).toContain('Set a limit');
    await act(() => byTestId('budget-row-shopping').props.onPress());
    expect(onEditCategory).toHaveBeenCalledWith('shopping');
  });

  it('says "refunded" rather than showing negative spend', async () => {
    const refundOnly: BudgetData = {
      ...DATA,
      transactions: [
        {
          id: 'r',
          accountId: 'cash',
          currency: 'INR',
          kind: 'refund',
          amount: 2_000_00,
          categoryId: 'food',
          merchant: 'Test Merchant',
          occurredAt: '2026-12-05T06:00:00Z',
        },
      ],
      recurringBills: [],
    };
    const { text } = await mount(
      <BudgetsView
        model={buildBudgetsModel(refundOnly, NOW)}
        onEditMonthly={jest.fn()}
        onEditCategory={jest.fn()}
      />,
    );
    expect(text()).toContain('₹2,000 refunded');
    expect(text()).not.toMatch(/[-−]₹/);
  });

  it('asks for a budget when none is set', async () => {
    const onEditMonthly = jest.fn();
    const { byTestId, act } = await mount(
      <BudgetsView
        model={buildBudgetsModel({ ...DATA, monthlyBudget: null }, NOW)}
        onEditMonthly={onEditMonthly}
        onEditCategory={jest.fn()}
      />,
    );
    await act(() => byTestId('set-monthly-budget').props.onPress());
    expect(onEditMonthly).toHaveBeenCalled();
  });
});

function fakeRepo(data: BudgetData) {
  return {
    getBudgetData: jest.fn(async () => data),
    setMonthlyBudget: jest.fn(async () => {}),
    setCategoryLimit: jest.fn(async () => {}),
  };
}

describe('EditBudgetView', () => {
  it('prefills and saves a category limit in paise', async () => {
    const repo = fakeRepo(DATA);
    const onDone = jest.fn();
    const { byTestId, act } = await mount(
      <EditBudgetView repository={repo} categoryId="food" onDone={onDone} />,
    );
    expect(byTestId('budget-amount-input').props.value).toBe('5000');
    await act(() =>
      byTestId('budget-amount-input').props.onChangeText('6,500.50'),
    );
    await act(() => byTestId('save-budget').props.onPress());
    expect(repo.setCategoryLimit).toHaveBeenCalledWith('food', 6_500_50);
    expect(onDone).toHaveBeenCalled();
  });

  it('removes the monthly budget only after confirming', async () => {
    const repo = fakeRepo(DATA);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const { byTestId, act } = await mount(
      <EditBudgetView repository={repo} onDone={jest.fn()} />,
    );
    await act(() => byTestId('remove-budget').props.onPress());
    expect(repo.setMonthlyBudget).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] ?? [];
    expect(buttons.map(b => b.text)).toEqual(['Cancel', 'Remove budget']);
    expect(buttons[1].style).toBe('destructive');

    await act(() => buttons[0].onPress?.());
    expect(repo.setMonthlyBudget).not.toHaveBeenCalled();
    await act(() => buttons[1].onPress?.());
    expect(repo.setMonthlyBudget).toHaveBeenCalledWith(null);
    alert.mockRestore();
  });

  it('says it could not load (not save) and retries, without offering Save', async () => {
    const repo = fakeRepo(DATA);
    repo.getBudgetData.mockRejectedValueOnce(new Error('db'));
    const { r, text, byTestId, act } = await mount(
      <EditBudgetView repository={repo} categoryId="food" onDone={jest.fn()} />,
    );
    expect(text()).toContain("Couldn't load this limit");
    expect(text()).not.toContain("Couldn't save");
    expect(r.root.findAll(n => n.props.testID === 'save-budget')).toHaveLength(
      0,
    );
    await act(() => byTestId('retry-load-budget').props.onPress());
    expect(byTestId('budget-amount-input').props.value).toBe('5000');
  });

  it('keeps Save disabled for an invalid amount and offers no Remove when unset', async () => {
    const repo = fakeRepo({ ...DATA, monthlyBudget: null });
    const { r, byTestId, act, text } = await mount(
      <EditBudgetView repository={repo} onDone={jest.fn()} />,
    );
    await act(() =>
      byTestId('budget-amount-input').props.onChangeText('12.345'),
    );
    expect(text()).toContain('at most 2 decimals');
    expect(
      r.root.findAll(n => n.props.testID === 'remove-budget'),
    ).toHaveLength(0);
    const save = r.root.find(
      n => n.props.testID === 'save-budget' && n.props.onPress,
    );
    expect(save.props.disabled).toBe(true);
  });
});
