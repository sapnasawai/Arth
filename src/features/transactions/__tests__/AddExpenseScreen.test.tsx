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
    getEditable: jest.fn(),
    updateExpense: jest.fn(async () => ({} as never)),
    deleteExpense: jest.fn(async () => {}),
    addExpense: jest.fn(async () => ({} as never)),
    addIncome: jest.fn(async () => ({} as never)),
    updateIncome: jest.fn(async () => ({} as never)),
    deleteIncome: jest.fn(async () => {}),
    ...overrides,
  } satisfies TransactionRepository;
}

type ViewProps = Parameters<typeof AddExpenseView>[0];

async function render(
  repo: TransactionRepository,
  editing?: ViewProps['editing'],
  // Income's tests pass onKindChange directly; rule tests pass extra props.
  extra: Partial<ViewProps> | ViewProps['onKindChange'] = {},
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
          {...(typeof extra === 'function' ? { onKindChange: extra } : extra)}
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
  const has = (id: string) =>
    r.root.findAll(n => n.props.testID === id).length > 0;
  const alwaysUse = () => r.root.findAllByType(Switch)[0];
  const flip = (on: boolean) =>
    ReactTestRenderer.act(async () => alwaysUse().props.onValueChange(on));
  return {
    r,
    onDone,
    type,
    press,
    chip,
    saveButton,
    text,
    has,
    alwaysUse,
    flip,
  };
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

describe('AddExpenseView accessibility', () => {
  it('names its choice groups and hides the decorative ₹ sign', async () => {
    const { r } = await render(fakeRepo());
    const groups = r.root
      .findAll(
        n =>
          n.props.accessibilityRole === 'radiogroup' &&
          typeof n.props.accessibilityLabel === 'string',
      )
      .map(n => n.props.accessibilityLabel);
    expect(groups).toEqual(expect.arrayContaining(['Category', 'Paid from']));
    const rupee = r.root.find(
      n => n.props.children === '₹' && n.props.accessibilityElementsHidden,
    );
    expect(rupee.props.importantForAccessibility).toBe('no');
  });

  it('announces an invalid amount on iOS', async () => {
    const { AccessibilityInfo } =
      jest.requireActual<typeof import('react-native')>('react-native');
    const spy = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
    const { type } = await render(fakeRepo());
    await type('amount-input', '1.234');
    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining('at most 2 decimals'),
    );
    spy.mockRestore();
  });

  it('says the form could not load (not save) and retries', async () => {
    const repo = fakeRepo();
    (repo.getQuickAddDefaults as jest.Mock).mockRejectedValueOnce(
      new Error('db'),
    );
    const { r, text, press, chip } = await render(repo);
    expect(text()).toContain("Couldn't load your accounts and categories");
    expect(text()).not.toContain("Couldn't save");
    const retry = r.root.find(
      n =>
        n.props.testID === 'retry-load' &&
        typeof n.props.onPress === 'function',
    );
    await press(retry);
    expect(text()).not.toContain("Couldn't load");
    expect(chip('Cash').props.accessibilityState.selected).toBe(true);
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

describe('AddExpenseView: income', () => {
  const WITH_CARD: QuickAddDefaults = {
    ...DEFAULTS,
    accounts: [
      ...DEFAULTS.accounts,
      {
        id: 'card',
        name: 'Test Card',
        kind: 'credit_card',
        currency: 'INR',
        balance: 0,
      },
    ],
    accountId: 'card', // last spend was on the card
  };

  it('switches to income: source instead of category and note', async () => {
    const onKindChange = jest.fn();
    const { press, chip, has, text } = await render(
      fakeRepo(),
      undefined,
      onKindChange,
    );
    expect(chip('Spend').props.accessibilityState.selected).toBe(true);
    expect(has('note-input')).toBe(true);

    await press(chip('Income'));
    expect(onKindChange).toHaveBeenCalledWith('income');
    expect(has('source-input')).toBe(true);
    expect(has('note-input')).toBe(false);
    expect(text()).not.toContain('Category');
    expect(text()).toContain('Received in');
  });

  it('saves income in paise with a trimmed source and the chosen account', async () => {
    const repo = fakeRepo();
    const { type, press, chip, saveButton, onDone } = await render(repo);
    await press(chip('Income'));
    await type('amount-input', '50,000');
    expect(saveButton().props.disabled).toBe(true); // no source yet

    await type('source-input', '  Test Employer ');
    await press(chip('Savings'));
    await press(saveButton());

    expect(repo.addIncome).toHaveBeenCalledWith({
      amount: 50_000_00,
      accountId: 'bank',
      source: 'Test Employer',
      occurredAt: NOW,
    });
    expect(repo.addExpense).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('fills the source from a suggestion', async () => {
    const repo = fakeRepo();
    const { type, press, chip, saveButton } = await render(repo);
    await press(chip('Income'));
    await type('amount-input', '1500.50');
    await press(chip('Freelance'));
    expect(chip('Freelance').props.accessibilityState.selected).toBe(true);
    await press(saveButton());
    expect(repo.addIncome).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 1_500_50, source: 'Freelance' }),
    );
  });

  it('rejects a source that looks like an account number', async () => {
    const { type, press, chip, saveButton, text } = await render(fakeRepo());
    await press(chip('Income'));
    await type('amount-input', '100');
    await type('source-input', 'Ref 1234.5678.9012');
    expect(text()).toContain('not an account or card number');
    expect(saveButton().props.disabled).toBe(true);
  });

  it('rejects ₹0 and blank sources', async () => {
    const { type, press, chip, saveButton } = await render(fakeRepo());
    await press(chip('Income'));
    await type('source-input', 'Salary');
    await type('amount-input', '0');
    expect(saveButton().props.disabled).toBe(true);
    await type('amount-input', '10');
    await type('source-input', '   ');
    expect(saveButton().props.disabled).toBe(true);
  });

  it('never offers a credit card for income, and moves off one', async () => {
    const repo = fakeRepo({
      getQuickAddDefaults: jest.fn(async () => WITH_CARD),
    });
    const { r, type, press, chip, saveButton } = await render(repo);
    expect(chip('Test Card').props.accessibilityState.selected).toBe(true);

    await press(chip('Income'));
    expect(
      r.root.findAll(n => n.props.accessibilityLabel === 'Test Card'),
    ).toHaveLength(0);
    expect(chip('Cash').props.accessibilityState.selected).toBe(true);

    await type('amount-input', '10');
    await type('source-input', 'Gift');
    await press(saveButton());
    expect(repo.addIncome).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: 'cash' }),
    );
  });

  it('picks the only valid account when the picker is hidden', async () => {
    // Last spend on the card; Cash is the only place income can go, so no
    // "Received in" picker is shown — Save must still work.
    const repo = fakeRepo({
      getQuickAddDefaults: jest.fn(async () => ({
        accounts: [DEFAULTS.accounts[0], WITH_CARD.accounts[2]],
        categoryId: null,
        accountId: 'card',
      })),
    });
    const { type, press, chip, saveButton, text } = await render(repo);
    await press(chip('Income'));
    expect(text()).not.toContain('Received in');
    await type('amount-input', '85000');
    await type('source-input', 'Salary');
    expect(saveButton().props.disabled).toBe(false);
    await press(saveButton());
    expect(repo.addIncome).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: 'cash', amount: 85_000_00 }),
    );
  });

  it('falls back to a valid account when the default is unknown', async () => {
    const repo = fakeRepo({
      getQuickAddDefaults: jest.fn(async () => ({
        ...DEFAULTS,
        accountId: '',
      })),
    });
    const { type, press, saveButton } = await render(repo);
    await type('amount-input', '20');
    await press(saveButton());
    expect(repo.addExpense).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: 'cash' }),
    );
  });

  it('always shows the transfer and refund hints for income', async () => {
    const { press, chip, text } = await render(fakeRepo());
    expect(text()).not.toContain("That isn't income");
    await press(chip('Income'));
    expect(text()).toContain(
      "Moved your own money between accounts? That isn't income. Use Move money in Accounts instead.",
    );
    expect(text()).toContain(
      'Got money back for a purchase? Edit or delete that spend instead.',
    );
  });

  it('warns, without blocking, when a spend sounds like a card-bill payment', async () => {
    const { type, has, saveButton } = await render(fakeRepo());
    await type('amount-input', '5000');
    await type('note-input', 'Test Bank card bill');
    expect(has('card-bill-warning')).toBe(true);
    expect(saveButton().props.disabled).toBe(false);
    await type('note-input', 'Test Cafe');
    expect(has('card-bill-warning')).toBe(false);
  });

  it('warns, without blocking, when the source sounds like a transfer', async () => {
    const repo = fakeRepo();
    const { press, chip, type, saveButton, has } = await render(repo);
    await press(chip('Income'));
    await type('amount-input', '2000');
    await type('source-input', 'Salary');
    expect(has('source-transfer-warning')).toBe(false);

    await type('source-input', 'ATM withdrawal');
    expect(has('source-transfer-warning')).toBe(true);
    expect(saveButton().props.disabled).toBe(false);
    await press(saveButton());
    expect(repo.addIncome).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'ATM withdrawal' }),
    );
  });

  it('explains when only credit cards exist', async () => {
    const repo = fakeRepo({
      getQuickAddDefaults: jest.fn(async () => ({
        accounts: [WITH_CARD.accounts[2]],
        categoryId: null,
        accountId: 'card',
      })),
    });
    const { type, press, chip, saveButton, text } = await render(repo);
    await press(chip('Income'));
    await type('amount-input', '10');
    await type('source-input', 'Gift');
    expect(text()).toContain('Add a bank, cash or wallet account');
    expect(saveButton().props.disabled).toBe(true);
  });

  describe('editing income', () => {
    const SALARY = {
      id: 'inc-1',
      accountId: 'bank',
      currency: 'INR' as const,
      kind: 'income' as const,
      amount: 50_000_00,
      source: 'Test Employer',
      occurredAt: '2026-12-01T04:00:00Z',
    };

    it('opens as income without the Spend/Income switch', async () => {
      const { r, has, chip } = await render(fakeRepo(), SALARY);
      expect(has('source-input')).toBe(true);
      expect(
        r.root.find(
          n =>
            n.props.testID === 'source-input' &&
            typeof n.props.onChangeText === 'function',
        ).props.value,
      ).toBe('Test Employer');
      expect(chip('Savings').props.accessibilityState.selected).toBe(true);
      expect(
        r.root.findAll(n => n.props.accessibilityLabel === 'Spend'),
      ).toHaveLength(0);
    });

    it('saves changes keeping the original date', async () => {
      const repo = fakeRepo();
      const { type, press, saveButton } = await render(repo, SALARY);
      await type('amount-input', '52000');
      await type('source-input', 'Test Employer bonus');
      await press(saveButton());
      expect(repo.updateIncome).toHaveBeenCalledWith('inc-1', {
        amount: 52_000_00,
        accountId: 'bank',
        source: 'Test Employer bonus',
        occurredAt: SALARY.occurredAt,
      });
      expect(repo.updateExpense).not.toHaveBeenCalled();
    });

    it('asks before deleting income, then deletes it', async () => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      const repo = fakeRepo();
      const { r, press, onDone, text } = await render(repo, SALARY);
      expect(text()).toContain('Delete income');
      await press(
        r.root.find(
          n =>
            n.props.testID === 'delete-expense' &&
            typeof n.props.onPress === 'function',
        ),
      );
      expect(alert.mock.calls[0][0]).toBe('Delete this income?');
      const buttons = alert.mock.calls[0][2]!;
      await ReactTestRenderer.act(async () => {
        await buttons.find(b => b.style === 'destructive')!.onPress!();
      });
      expect(repo.deleteIncome).toHaveBeenCalledWith('inc-1');
      expect(repo.deleteExpense).not.toHaveBeenCalled();
      expect(onDone).toHaveBeenCalled();
      alert.mockRestore();
    });
  });
});

describe('AddExpenseView: category rules and income', () => {
  // Synthetic only.
  const RULES: CategoryRule[] = [
    { merchantKey: 'test cafe', merchantName: 'Test Cafe', categoryId: 'food' },
  ];
  const fakeRules = () => ({
    listRules: jest.fn(async () => RULES),
    upsertRule: jest.fn(async () => RULES[0]),
  });

  it('shows no rule caption or toggle in income mode, even when the source matches a rule', async () => {
    const repo = fakeRepo();
    const rules = fakeRules();
    const { type, press, chip, saveButton, has, alwaysUse, text } =
      await render(repo, undefined, { rules });

    // In spend mode the rule applies…
    await type('note-input', 'Test Cafe');
    expect(has('rule-applied')).toBe(true);

    // …but income has no category, so nothing rule-related is shown.
    await press(chip('Income'));
    await type('source-input', 'Test Cafe');
    await type('amount-input', '500');
    expect(has('rule-applied')).toBe(false);
    expect(alwaysUse()).toBeUndefined();
    expect(text()).not.toContain('Always use');
    expect(has('manage-rules')).toBe(false);

    await press(saveButton());
    expect(repo.addIncome).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'Test Cafe' }),
    );
    expect(rules.upsertRule).not.toHaveBeenCalled();
  });

  it('has no Manage category rules link when editing income', async () => {
    const income = {
      id: 'income-1',
      accountId: 'bank',
      currency: 'INR' as const,
      kind: 'income' as const,
      amount: 5_000_00,
      source: 'Test Cafe',
      occurredAt: '2026-12-01T06:00:00Z',
    };
    const { has, alwaysUse } = await render(fakeRepo(), income, {
      rules: fakeRules(),
      onManageRules: jest.fn(),
    });
    expect(has('manage-rules')).toBe(false);
    expect(alwaysUse()).toBeUndefined();
  });
});

describe('AddExpenseView: choosing the date (T8)', () => {
  // NOW is 12 Dec 2026, 14:00 IST. Synthetic only.
  const pressable = (r: ReactTestRenderer.ReactTestRenderer, id: string) =>
    r.root.find(
      n =>
        n.props.testID === id &&
        typeof n.props.onPress === 'function' &&
        n.props.accessibilityRole !== undefined,
    );
  const day = (r: ReactTestRenderer.ReactTestRenderer, label: string) =>
    r.root.find(
      n =>
        n.props.accessibilityLabel === label &&
        n.props.accessibilityRole === 'button' &&
        typeof n.props.onPress === 'function',
    );

  it('defaults to today and stamps a new spend "now"', async () => {
    const repo = fakeRepo();
    const { r, type, press, saveButton } = await render(repo);
    expect(
      pressable(r, 'entry-date-today').props.accessibilityState.selected,
    ).toBe(true);
    await type('amount-input', '40');
    await press(saveButton());
    expect(repo.addExpense).toHaveBeenCalledWith(
      expect.objectContaining({ occurredAt: NOW }),
    );
  });

  it('back-dates a spend to yesterday at noon IST', async () => {
    const repo = fakeRepo();
    const { r, type, press, saveButton, text } = await render(repo);
    expect(text()).toContain('Spent on');
    await type('amount-input', '40');
    await press(pressable(r, 'entry-date-yesterday'));
    await press(saveButton());
    expect(repo.addExpense).toHaveBeenCalledWith(
      expect.objectContaining({ occurredAt: '2026-12-11T06:30:00.000Z' }),
    );
  });

  it('dates income from the calendar, in a previous month', async () => {
    const repo = fakeRepo();
    const { r, type, press, chip, saveButton, text } = await render(repo);
    await press(chip('Income'));
    expect(text()).toContain('Received on');
    await type('amount-input', '50000');
    await press(chip('Salary'));
    await press(pressable(r, 'entry-date-pick'));
    await press(pressable(r, 'entry-date-calendar-previous'));
    await press(day(r, 'Monday, 30 November 2026'));
    await press(saveButton());
    expect(repo.addIncome).toHaveBeenCalledWith({
      amount: 50_000_00,
      accountId: 'cash',
      source: 'Salary',
      occurredAt: '2026-11-30T06:30:00.000Z',
    });
  });

  it('says so when the chosen day is no longer available, and saves nothing', async () => {
    const repo = fakeRepo();
    let now = NOW;
    const { r, type, press, saveButton, has } = await render(repo, undefined, {
      getNow: () => now,
    });
    await type('amount-input', '40');
    // Pick the earliest allowed day: 1 Dec 2025.
    await press(pressable(r, 'entry-date-pick'));
    for (let i = 0; i < 12; i++) {
      await press(pressable(r, 'entry-date-calendar-previous'));
    }
    await press(day(r, 'Monday, 1 December 2025'));
    // The form stays open into January; December 2025 is now too far back.
    now = '2027-01-01T06:00:00.000Z';
    await press(saveButton());
    expect(has('date-unavailable')).toBe(true);
    expect(repo.addExpense).not.toHaveBeenCalled();

    await press(pressable(r, 'entry-date-today'));
    expect(has('date-unavailable')).toBe(false);
    await press(saveButton());
    expect(repo.addExpense).toHaveBeenCalledWith(
      expect.objectContaining({ occurredAt: now }),
    );
  });

  it('never offers a future day', async () => {
    const { r, press } = await render(fakeRepo());
    await press(pressable(r, 'entry-date-pick'));
    expect(day(r, 'Sunday, 13 December 2026').props.disabled).toBe(true);
    expect(day(r, 'Saturday, 12 December 2026, today').props.disabled).toBe(
      false,
    );
  });

  describe('when editing', () => {
    const SPEND = {
      id: 'spend-1',
      accountId: 'bank',
      currency: 'INR' as const,
      kind: 'expense' as const,
      amount: 300_00,
      categoryId: 'food' as const,
      merchant: 'Test Cafe',
      occurredAt: '2026-12-01T06:00:00Z',
    };

    it('shows the saved date', async () => {
      const { r } = await render(fakeRepo(), SPEND);
      const chip = pressable(r, 'entry-date-pick');
      expect(chip.props.accessibilityState.selected).toBe(true);
      expect(chip.props.accessibilityLabel).toBe(
        'Tuesday, 1 December 2026. Pick another date',
      );
    });

    it('moves a spend to another day', async () => {
      const repo = fakeRepo();
      const { r, press, saveButton } = await render(repo, SPEND);
      await press(pressable(r, 'entry-date-today'));
      await press(saveButton());
      expect(repo.updateExpense).toHaveBeenCalledWith(
        'spend-1',
        expect.objectContaining({ occurredAt: NOW }),
      );
    });

    it('keeps the saved time when the day is picked again', async () => {
      const repo = fakeRepo();
      const { r, press, saveButton } = await render(repo, SPEND);
      await press(pressable(r, 'entry-date-pick'));
      await press(day(r, 'Tuesday, 1 December 2026'));
      await press(saveButton());
      expect(repo.updateExpense).toHaveBeenCalledWith(
        'spend-1',
        expect.objectContaining({ occurredAt: SPEND.occurredAt }),
      );
    });

    it('moves income to another day', async () => {
      const repo = fakeRepo();
      const salary = {
        id: 'inc-1',
        accountId: 'bank',
        currency: 'INR' as const,
        kind: 'income' as const,
        amount: 50_000_00,
        source: 'Test Employer',
        occurredAt: NOW,
      };
      const { r, press, saveButton } = await render(repo, salary);
      await press(pressable(r, 'entry-date-yesterday'));
      await press(saveButton());
      expect(repo.updateIncome).toHaveBeenCalledWith(
        'inc-1',
        expect.objectContaining({ occurredAt: '2026-12-11T06:30:00.000Z' }),
      );
    });
  });
});
