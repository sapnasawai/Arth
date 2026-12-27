/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import type {
  AccountRepository,
  AccountWithUsage,
} from '../../../data/repositories/accountRepository';
import { ThemeProvider } from '../../../ui';
import { AccountsView } from '../screens/AccountsScreen';
import { EditAccountView } from '../screens/EditAccountScreen';

// Synthetic accounts only.
const ACCOUNTS: AccountWithUsage[] = [
  {
    id: 'bank',
    name: 'Test Savings ••0000',
    kind: 'bank',
    currency: 'INR',
    balance: 52_000_50,
    transactionCount: 4,
    transferCount: 0,
  },
  {
    id: 'card',
    name: 'Test Card',
    kind: 'credit_card',
    currency: 'INR',
    balance: 3_200_00,
    transactionCount: 0,
    transferCount: 0,
  },
];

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
  const has = (id: string) =>
    r.root.findAll(n => n.props.testID === id).length > 0;
  const act = (fn: () => unknown) =>
    ReactTestRenderer.act(async () => {
      fn();
    });
  const chip = (label: string) =>
    r.root.find(
      n =>
        n.props.accessibilityRole === 'radio' &&
        n.props.accessibilityLabel === label &&
        n.props.onPress,
    );
  return { r, text, byTestId, has, act, chip };
}

function fakeRepo() {
  return {
    listAccounts: jest.fn(async () => ACCOUNTS),
    addAccount: jest.fn(async () => ACCOUNTS[0]),
    updateAccount: jest.fn(async () => {}),
    deleteAccount: jest.fn(async () => {}),
  } satisfies AccountRepository;
}

describe('AccountsView', () => {
  it('lists accounts with what each balance means', async () => {
    const onEdit = jest.fn();
    const { text, byTestId, act } = await mount(
      <AccountsView accounts={ACCOUNTS} onAdd={jest.fn()} onEdit={onEdit} />,
    );
    expect(text()).toContain('₹52,000.50');
    expect(text()).toContain('Credit card · amount owed');
    await act(() => byTestId('account-card').props.onPress());
    expect(onEdit).toHaveBeenCalledWith('card');
  });
});

describe('AccountsView: card in credit', () => {
  it('shows a credit as "in credit", not in the owed style', async () => {
    const credit: AccountWithUsage = { ...ACCOUNTS[1], balance: -500_00 };
    const { r, text } = await mount(
      <AccountsView accounts={[credit]} onAdd={jest.fn()} onEdit={jest.fn()} />,
    );
    expect(text()).toContain('Credit card · in credit');
    // The design-system Text (it takes `tone`), not the native one inside.
    const amount = r.root.find(
      n =>
        n.props.tabular === true &&
        'tone' in n.props &&
        [n.props.children].flat().join('') === '₹500',
    );
    expect(amount.props.tone).not.toBe('negative');
  });
});

describe('EditAccountView: card in credit', () => {
  it('renames a card in credit without wiping the credit', async () => {
    const repository = fakeRepo();
    repository.listAccounts.mockResolvedValue([
      { ...ACCOUNTS[1], balance: -500_00 },
    ]);
    const ui = await mount(
      <EditAccountView
        repository={repository}
        accountId="card"
        onDone={jest.fn()}
      />,
    );
    expect(ui.byTestId('account-balance').props.value).toBe('-500');
    expect(ui.has('card-credit-hint')).toBe(true);
    await ui.act(() =>
      ui.byTestId('account-name').props.onChangeText('Test Card 2'),
    );
    await ui.act(() => ui.byTestId('save-account').props.onPress());
    expect(repository.updateAccount).toHaveBeenCalledWith('card', {
      name: 'Test Card 2',
      balance: -500_00,
    });
  });
});

describe('AccountsView: Move money', () => {
  it('offers Move money once there are two accounts', async () => {
    const onMoveMoney = jest.fn();
    const two = await mount(
      <AccountsView
        accounts={ACCOUNTS}
        onAdd={jest.fn()}
        onEdit={jest.fn()}
        onMoveMoney={onMoveMoney}
      />,
    );
    await two.act(() => two.byTestId('move-money').props.onPress());
    expect(onMoveMoney).toHaveBeenCalled();
    const one = await mount(
      <AccountsView
        accounts={[ACCOUNTS[0]]}
        onAdd={jest.fn()}
        onEdit={jest.fn()}
        onMoveMoney={jest.fn()}
      />,
    );
    expect(one.has('move-money')).toBe(false);
  });
});

describe('EditAccountView', () => {
  it('adds a credit card with the amount owed in paise', async () => {
    const repository = fakeRepo();
    const onDone = jest.fn();
    const { byTestId, act, chip } = await mount(
      <EditAccountView repository={repository} onDone={onDone} />,
    );
    await act(() => chip('Credit card').props.onPress());
    await act(() =>
      byTestId('account-name').props.onChangeText('Test Card ••4321'),
    );
    await act(() => byTestId('account-balance').props.onChangeText('1,250.75'));
    await act(() => byTestId('save-account').props.onPress());
    expect(repository.addAccount).toHaveBeenCalledWith({
      name: 'Test Card ••4321',
      kind: 'credit_card',
      balance: 1_250_75,
    });
    expect(onDone).toHaveBeenCalled();
  });

  it('allows an empty balance as ₹0', async () => {
    const repository = fakeRepo();
    const { byTestId, act } = await mount(
      <EditAccountView repository={repository} onDone={jest.fn()} />,
    );
    await act(() => byTestId('account-name').props.onChangeText('Test Wallet'));
    await act(() => byTestId('save-account').props.onPress());
    expect(repository.addAccount).toHaveBeenCalledWith(
      expect.objectContaining({ balance: 0 }),
    );
  });

  it('refuses a name that looks like an account number, and says why', async () => {
    const { r, byTestId, act, text } = await mount(
      <EditAccountView repository={fakeRepo()} onDone={jest.fn()} />,
    );
    await act(() =>
      byTestId('account-name').props.onChangeText('Savings 1234 5678 9012'),
    );
    expect(text()).toContain('Use a nickname, not an account or card number');
    expect(
      r.root.find(n => n.props.testID === 'save-account' && n.props.onPress)
        .props.disabled,
    ).toBe(true);
  });

  it('edits name and balance, but not the type, of an existing account', async () => {
    const repository = fakeRepo();
    const { r, byTestId, act } = await mount(
      <EditAccountView
        repository={repository}
        accountId="card"
        onDone={jest.fn()}
      />,
    );
    expect(
      r.root.findAll(n => n.props.accessibilityLabel === 'Account type'),
    ).toHaveLength(0);
    expect(byTestId('account-balance').props.value).toBe('3200');
    await act(() => byTestId('account-balance').props.onChangeText('2800'));
    await act(() => byTestId('save-account').props.onPress());
    expect(repository.updateAccount).toHaveBeenCalledWith('card', {
      name: 'Test Card',
      balance: 2_800_00,
    });
  });

  it('blocks delete for an account used by transfers, and says why', async () => {
    const repository = fakeRepo();
    repository.listAccounts.mockResolvedValue([
      { ...ACCOUNTS[1], transferCount: 1 },
    ]);
    const ui = await mount(
      <EditAccountView
        repository={repository}
        accountId="card"
        onDone={jest.fn()}
      />,
    );
    expect(ui.has('delete-account')).toBe(false);
    expect(ui.text()).toContain("1 transfer, so it can't be deleted");
  });

  it('offers delete only for an account with no spends', async () => {
    const used = await mount(
      <EditAccountView
        repository={fakeRepo()}
        accountId="bank"
        onDone={jest.fn()}
      />,
    );
    expect(used.has('delete-account')).toBe(false);
    expect(used.text()).toContain("4 spends, so it can't be deleted");
    const unused = await mount(
      <EditAccountView
        repository={fakeRepo()}
        accountId="card"
        onDone={jest.fn()}
      />,
    );
    expect(unused.has('delete-account')).toBe(true);
  });
});
