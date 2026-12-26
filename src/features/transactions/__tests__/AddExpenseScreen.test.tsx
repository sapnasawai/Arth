/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Alert, Switch, Text } from 'react-native';
import type { CategoryRule } from '../../../core/categoryRules';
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
    getExpense: jest.fn(),
    updateExpense: jest.fn(async () => ({} as never)),
    deleteExpense: jest.fn(async () => {}),
    addExpense: jest.fn(async () => ({} as never)),
    ...overrides,
  } satisfies TransactionRepository;
}

type ViewProps = Parameters<typeof AddExpenseView>[0];

async function render(
  repo: TransactionRepository,
  editing?: ViewProps['editing'],
  extra: Partial<ViewProps> = {},
) {
  const onDone = jest.fn();
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">
        <AddExpenseView
          repository={repo}
          onDone={onDone}
          getNow={() => NOW}
          editing={editing}
          {...extra}
        />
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
  const alwaysUse = () => r.root.findAllByType(Switch)[0];
  const flip = (on: boolean) =>
    ReactTestRenderer.act(async () => alwaysUse().props.onValueChange(on));
  return { r, onDone, type, press, chip, saveButton, text, alwaysUse, flip };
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

describe('AddExpenseView in edit mode', () => {
  const SPEND = {
    id: 'spend-1',
    accountId: 'bank',
    currency: 'INR' as const,
    kind: 'expense' as const,
    amount: 1_250_50,
    categoryId: 'groceries' as const,
    merchant: 'Weekly vegetables',
    occurredAt: '2026-12-01T06:00:00Z',
  };
  const valueOf = (r: ReactTestRenderer.ReactTestRenderer, id: string) =>
    r.root.find(
      n => n.props.testID === id && typeof n.props.onChangeText === 'function',
    ).props.value;

  it('opens with the spend’s amount, category, account and note', async () => {
    const { r, chip, text } = await render(fakeRepo(), SPEND);
    expect(valueOf(r, 'amount-input')).toBe('1250.50');
    expect(valueOf(r, 'note-input')).toBe('Weekly vegetables');
    expect(chip('Groceries').props.accessibilityState.selected).toBe(true);
    expect(chip('Savings').props.accessibilityState.selected).toBe(true);
    expect(text()).toContain('Save changes');
  });

  it('shows an empty note when the spend was named after its category', async () => {
    const { r } = await render(fakeRepo(), { ...SPEND, merchant: 'Groceries' });
    expect(valueOf(r, 'note-input')).toBe('');
  });

  it('saves changes but keeps the original date', async () => {
    const repo = fakeRepo();
    const { type, press, saveButton, onDone } = await render(repo, SPEND);
    await type('amount-input', '99');
    await press(saveButton());

    expect(repo.updateExpense).toHaveBeenCalledWith('spend-1', {
      amount: 99_00,
      categoryId: 'groceries',
      accountId: 'bank',
      merchant: 'Weekly vegetables',
      occurredAt: SPEND.occurredAt,
    });
    expect(repo.addExpense).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalled();
  });

  it('asks before deleting, and deletes only on confirm', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const repo = fakeRepo();
    const { r, press, onDone } = await render(repo, SPEND);
    const deleteButton = r.root.find(
      n =>
        n.props.testID === 'delete-expense' &&
        typeof n.props.onPress === 'function',
    );

    await press(deleteButton);
    const buttons = alert.mock.calls[0][2]!;
    expect(alert.mock.calls[0][0]).toBe('Delete this spend?');
    expect(repo.deleteExpense).not.toHaveBeenCalled();

    await ReactTestRenderer.act(async () => {
      await buttons.find(b => b.style === 'destructive')!.onPress!();
    });
    expect(repo.deleteExpense).toHaveBeenCalledWith('spend-1');
    expect(onDone).toHaveBeenCalled();
    alert.mockRestore();
  });

  it('has no Delete button when adding', async () => {
    const { r } = await render(fakeRepo());
    expect(
      r.root.findAll(n => n.props.testID === 'delete-expense'),
    ).toHaveLength(0);
  });
});

describe('AddExpenseView with category rules', () => {
  // Synthetic merchants only.
  const RULES: CategoryRule[] = [
    { merchantKey: 'test cafe', merchantName: 'Test Cafe', categoryId: 'food' },
  ];
  function fakeRules(rules: CategoryRule[] = RULES) {
    return {
      listRules: jest.fn(async () => rules),
      upsertRule: jest.fn(async (merchant: string, categoryId) => ({
        merchantKey: merchant.toLowerCase(),
        merchantName: merchant,
        categoryId,
      })),
    } satisfies ViewProps['rules'];
  }

  it('preselects the rule’s category for a matching merchant, visibly', async () => {
    const repo = fakeRepo();
    const { type, press, chip, saveButton, text } = await render(
      repo,
      undefined,
      { rules: fakeRules() },
    );
    expect(chip('Transport').props.accessibilityState.selected).toBe(true);

    await type('note-input', 'test  cafe');
    expect(chip('Food & dining').props.accessibilityState.selected).toBe(true);
    expect(text()).toContain('Picked by your rule for “test  cafe”');

    await type('amount-input', '80');
    await press(saveButton());
    expect(repo.addExpense).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: 'food', merchant: 'test  cafe' }),
    );
  });

  it('goes back to the default when the note stops matching', async () => {
    const { type, chip, text } = await render(fakeRepo(), undefined, {
      rules: fakeRules(),
    });
    await type('note-input', 'Test Cafe');
    await type('note-input', 'Test Cafeteria');
    expect(chip('Transport').props.accessibilityState.selected).toBe(true);
    expect(text()).not.toContain('Picked by your rule');
  });

  it('never overrides a category the user picked', async () => {
    const { type, press, chip } = await render(fakeRepo(), undefined, {
      rules: fakeRules(),
    });
    await press(chip('Shopping'));
    await type('note-input', 'Test Cafe');
    expect(chip('Shopping').props.accessibilityState.selected).toBe(true);
  });

  it('offers "Always use", off by default, and saves no rule unless switched on', async () => {
    const repo = fakeRepo();
    const rules = fakeRules([]);
    const { type, saveButton, press, alwaysUse, text } = await render(
      repo,
      undefined,
      { rules },
    );
    // No merchant yet: nothing to offer.
    expect(alwaysUse()).toBeUndefined();

    await type('amount-input', '45');
    await type('note-input', 'Test Bakery');
    expect(text()).toContain('Always use Transport for “Test Bakery”');
    expect(alwaysUse().props.value).toBe(false);

    await press(saveButton());
    expect(repo.addExpense).toHaveBeenCalled();
    expect(rules.upsertRule).not.toHaveBeenCalled();
  });

  it('saves the rule when the user switches it on', async () => {
    const repo = fakeRepo();
    const rules = fakeRules([]);
    const { type, saveButton, press, chip, flip } = await render(
      repo,
      undefined,
      { rules },
    );
    await type('amount-input', '45');
    await type('note-input', 'Test Bakery');
    await press(chip('Food & dining'));
    await flip(true);
    await press(saveButton());
    expect(rules.upsertRule).toHaveBeenCalledWith('Test Bakery', 'food');
    expect(repo.addExpense).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: 'food', merchant: 'Test Bakery' }),
    );
  });

  it('turns the toggle off again when the category changes after agreeing', async () => {
    const rules = fakeRules([]);
    const { type, saveButton, press, chip, flip, alwaysUse } = await render(
      fakeRepo(),
      undefined,
      { rules },
    );
    await type('amount-input', '45');
    await type('note-input', 'Test Bakery');
    await flip(true);
    await press(chip('Groceries'));
    expect(alwaysUse().props.value).toBe(false);
    await press(saveButton());
    expect(rules.upsertRule).not.toHaveBeenCalled();
  });

  it('does not switch itself back on when the note changes away and back', async () => {
    const rules = fakeRules([]);
    const { type, flip, alwaysUse, press, saveButton } = await render(
      fakeRepo(),
      undefined,
      { rules },
    );
    await type('amount-input', '45');
    await type('note-input', 'Test Bakery');
    await flip(true);
    expect(alwaysUse().props.value).toBe(true);
    await type('note-input', 'Test Bakery 2');
    expect(alwaysUse().props.value).toBe(false);
    await type('note-input', 'Test Bakery');
    expect(alwaysUse().props.value).toBe(false);
    await press(saveButton());
    expect(rules.upsertRule).not.toHaveBeenCalled();
  });

  it('re-reads rules when asked (e.g. back from Manage category rules)', async () => {
    const rules = fakeRules([]);
    const repo = fakeRepo();
    const props = {
      repository: repo,
      onDone: jest.fn(),
      getNow: () => NOW,
      rules,
    };
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = ReactTestRenderer.create(
        <ThemeProvider scheme="light">
          <AddExpenseView {...props} rulesRefreshKey={0} />
        </ThemeProvider>,
      );
    });
    expect(rules.listRules).toHaveBeenCalledTimes(1);
    rules.listRules.mockResolvedValueOnce(RULES);
    await ReactTestRenderer.act(async () => {
      r.update(
        <ThemeProvider scheme="light">
          <AddExpenseView {...props} rulesRefreshKey={1} />
        </ThemeProvider>,
      );
    });
    expect(rules.listRules).toHaveBeenCalledTimes(2);
    const note = r.root.find(
      n =>
        n.props.testID === 'note-input' &&
        typeof n.props.onChangeText === 'function',
    );
    await ReactTestRenderer.act(async () =>
      note.props.onChangeText('Test Cafe'),
    );
    const food = r.root.find(
      n =>
        n.props.accessibilityRole === 'radio' &&
        n.props.accessibilityLabel === 'Food & dining' &&
        n.props.onPress,
    );
    expect(food.props.accessibilityState.selected).toBe(true);
  });

  it('offers to change a rule the user overrode, and offers nothing when it agrees', async () => {
    const { type, press, chip, text, alwaysUse } = await render(
      fakeRepo(),
      undefined,
      { rules: fakeRules() },
    );
    await type('note-input', 'Test Cafe');
    expect(alwaysUse()).toBeUndefined(); // the rule already says Food
    await press(chip('Groceries'));
    expect(text()).toContain('Always use Groceries for “Test Cafe”');
    expect(text()).toContain('Replaces your rule (Food & dining)');
  });

  it('saves nothing if the rule can’t be saved', async () => {
    const repo = fakeRepo();
    const rules = fakeRules([]);
    rules.upsertRule.mockRejectedValueOnce(new Error('db'));
    const { type, saveButton, press, flip, text, onDone } = await render(
      repo,
      undefined,
      { rules },
    );
    await type('amount-input', '45');
    await type('note-input', 'Test Bakery');
    await flip(true);
    await press(saveButton());
    expect(repo.addExpense).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(text()).toContain("Couldn't save");
  });

  it('still works when rules can’t be loaded', async () => {
    const repo = fakeRepo();
    const rules = fakeRules();
    rules.listRules.mockRejectedValueOnce(new Error('db'));
    const { type, saveButton, press, alwaysUse } = await render(
      repo,
      undefined,
      { rules },
    );
    await type('amount-input', '20');
    await type('note-input', 'Test Cafe');
    expect(alwaysUse()).toBeUndefined();
    await press(saveButton());
    expect(repo.addExpense).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: 'transport' }),
    );
  });

  it('does not change an edited spend’s category from a rule, but offers to learn', async () => {
    const repo = fakeRepo();
    const rules = fakeRules();
    const spend = {
      id: 'spend-2',
      accountId: 'cash',
      currency: 'INR' as const,
      kind: 'expense' as const,
      amount: 80_00,
      categoryId: 'shopping' as const,
      merchant: 'Test Cafe',
      occurredAt: '2026-12-01T06:00:00Z',
    };
    const { chip, flip, press, saveButton } = await render(repo, spend, {
      rules,
    });
    expect(chip('Shopping').props.accessibilityState.selected).toBe(true);
    await flip(true);
    await press(saveButton());
    expect(rules.upsertRule).toHaveBeenCalledWith('Test Cafe', 'shopping');
    expect(repo.updateExpense).toHaveBeenCalledWith(
      'spend-2',
      expect.objectContaining({ categoryId: 'shopping' }),
    );
  });

  it('links to the rules screen when editing', async () => {
    const onManageRules = jest.fn();
    const spend = {
      id: 'spend-3',
      accountId: 'cash',
      currency: 'INR' as const,
      kind: 'expense' as const,
      amount: 80_00,
      categoryId: 'food' as const,
      merchant: 'Test Cafe',
      occurredAt: '2026-12-01T06:00:00Z',
    };
    const { r, press } = await render(fakeRepo(), spend, { onManageRules });
    const link = r.root.find(
      n =>
        n.props.testID === 'manage-rules' &&
        typeof n.props.onPress === 'function',
    );
    expect(link.props.accessibilityRole).toBe('link');
    await press(link);
    expect(onManageRules).toHaveBeenCalled();
  });
});
