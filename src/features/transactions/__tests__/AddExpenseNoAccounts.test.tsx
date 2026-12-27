/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import type { TransactionRepository } from '../../../data/repositories/transactionRepository';
import { ThemeProvider } from '../../../ui';
import { AddExpenseView } from '../screens/AddExpenseScreen';

function repoWithNoAccounts() {
  return {
    listTransactions: jest.fn(async () => []),
    getQuickAddDefaults: jest.fn(async () => ({
      accounts: [],
      categoryId: null,
      accountId: '',
    })),
    getEditable: jest.fn(),
    updateExpense: jest.fn(async () => ({} as never)),
    deleteExpense: jest.fn(async () => {}),
    addExpense: jest.fn(async () => ({} as never)),
    addIncome: jest.fn(async () => ({} as never)),
    updateIncome: jest.fn(async () => ({} as never)),
    deleteIncome: jest.fn(async () => {}),
  } satisfies TransactionRepository;
}

async function render(onAddAccount?: () => void) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">
        <AddExpenseView
          repository={repoWithNoAccounts()}
          onDone={jest.fn()}
          onAddAccount={onAddAccount}
        />
      </ThemeProvider>,
    );
  });
  const has = (id: string) =>
    r.root.findAll(n => n.props.testID === id).length > 0;
  return { r, has };
}

describe('AddExpenseView with no accounts', () => {
  it('explains that an account is needed and offers to add one', async () => {
    const onAddAccount = jest.fn();
    const { r, has } = await render(onAddAccount);
    expect(has('add-needs-account')).toBe(true);
    // No form whose Save could never be enabled.
    expect(has('amount-input')).toBe(false);
    expect(has('save-expense')).toBe(false);

    await ReactTestRenderer.act(async () =>
      r.root
        .find(
          n =>
            n.props.testID === 'add-account-first' &&
            typeof n.props.onPress === 'function',
        )
        .props.onPress(),
    );
    expect(onAddAccount).toHaveBeenCalledTimes(1);
  });

  it('still explains itself when no add-account action is wired', async () => {
    const { has } = await render();
    expect(has('add-needs-account')).toBe(true);
    expect(has('add-account-first')).toBe(false);
  });
});
