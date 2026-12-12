/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import type {
  QuickAddDefaults,
  TransactionRepository,
} from '../../../data/repositories/transactionRepository';
import { ThemeProvider } from '../../../ui';
import { AddExpenseView } from '../screens/AddExpenseScreen';

const NOW = '2026-12-12T08:30:00Z';

const DEFAULTS: QuickAddDefaults = {
  accounts: [
    { id: 'cash', name: 'Cash', kind: 'cash', currency: 'INR', balance: 0 },
    { id: 'bank', name: 'Savings', kind: 'bank', currency: 'INR', balance: 0 },
  ],
  categoryId: 'transport',
  accountId: 'cash',
};

function fakeRepo(overrides: Partial<TransactionRepository> = {}) {
  return {
    listTransactions: jest.fn(async () => []),
    getQuickAddDefaults: jest.fn(async () => DEFAULTS),
    addExpense: jest.fn(async () => ({} as never)),
    ...overrides,
  } satisfies TransactionRepository;
}

async function render(repo: TransactionRepository) {
  const onDone = jest.fn();
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">
        <AddExpenseView repository={repo} onDone={onDone} getNow={() => NOW} />
      </ThemeProvider>,
    );
  });
  // The interactive layer: the node carrying the handler, not its host wrapper.
  const byTestId = (id: string) =>
    r.root.find(
      n =>
        n.props.testID === id &&
        (typeof n.props.onPress === 'function' ||
          typeof n.props.onChangeText === 'function'),
    );
  const type = (id: string, value: string) =>
    ReactTestRenderer.act(async () => byTestId(id).props.onChangeText(value));
  const press = (node: ReactTestRenderer.ReactTestInstance) =>
    ReactTestRenderer.act(async () => node.props.onPress());
  const chip = (label: string) =>
    r.root.find(
      n =>
        n.props.accessibilityRole === 'radio' &&
        n.props.accessibilityLabel === label &&
        n.props.onPress,
    );
  const saveButton = () => byTestId('save-expense');
  const text = () =>
    r.root
      .findAllByType(Text)
      .map(t => [t.props.children].flat().join(''))
      .join('\n');
  return { r, onDone, type, press, chip, saveButton, text };
}

describe('AddExpenseView', () => {
  it('starts with the last-used category and account selected', async () => {
    const { chip } = await render(fakeRepo());
    expect(chip('Transport').props.accessibilityState.selected).toBe(true);
    expect(chip('Cash').props.accessibilityState.selected).toBe(true);
  });

  it('keeps Save disabled until a valid amount is entered', async () => {
    const { type, saveButton, text } = await render(fakeRepo());
    expect(saveButton().props.disabled).toBe(true);

    await type('amount-input', '20.505');
    expect(saveButton().props.disabled).toBe(true);
    expect(text()).toContain('at most 2 decimals');

    await type('amount-input', '20');
    expect(saveButton().props.disabled).toBe(false);
    expect(text()).toContain('Save ₹20');
  });

  it('saves the spend in paise with the chosen category, account and note', async () => {
    const repo = fakeRepo();
    const { type, press, chip, saveButton, onDone } = await render(repo);

    await type('amount-input', '1,250.50');
    await press(chip('Groceries'));
    await press(chip('Savings'));
    await type('note-input', '  Weekly vegetables ');
    await press(saveButton());

    expect(repo.addExpense).toHaveBeenCalledWith({
      amount: 1_250_50,
      categoryId: 'groceries',
      accountId: 'bank',
      merchant: 'Weekly vegetables',
      occurredAt: NOW,
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('uses the category name when no note is given', async () => {
    const repo = fakeRepo();
    const { type, press, saveButton } = await render(repo);
    await type('amount-input', '20');
    await press(saveButton());
    expect(repo.addExpense).toHaveBeenCalledWith(
      expect.objectContaining({
        merchant: 'Transport',
        categoryId: 'transport',
      }),
    );
  });

  it('shows an error and stays open if saving fails', async () => {
    const repo = fakeRepo({
      addExpense: jest.fn(async () => {
        throw new Error('disk full');
      }),
    });
    const { type, press, saveButton, text, onDone } = await render(repo);
    await type('amount-input', '20');
    await press(saveButton());

    expect(text()).toContain("Couldn't save");
    expect(text()).not.toContain('disk full');
    expect(onDone).not.toHaveBeenCalled();
    expect(saveButton().props.disabled).toBe(false);
  });
});
