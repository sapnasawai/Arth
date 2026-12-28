/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Alert, Text } from 'react-native';
import type { Transfer } from '../../../core/transfers';
import type { Account } from '../../../core/types';
import { ThemeProvider } from '../../../ui';
import { TransferView } from '../screens/TransferScreen';

const NOW = '2026-12-15T08:30:00Z';

// Synthetic accounts only.
const ACCOUNTS: Account[] = [
  {
    id: 'bank',
    name: 'Test Savings',
    kind: 'bank',
    currency: 'INR',
    balance: 50_000_00,
  },
  { id: 'cash', name: 'Cash', kind: 'cash', currency: 'INR', balance: 300_00 },
  {
    id: 'card',
    name: 'Test Card',
    kind: 'credit_card',
    currency: 'INR',
    balance: 12_345_50,
  },
  {
    id: 'card2',
    name: 'Other Card',
    kind: 'credit_card',
    currency: 'INR',
    balance: 100_00,
  },
];

const EXISTING: Transfer = {
  id: 'x1',
  kind: 'transfer',
  fromAccountId: 'bank',
  toAccountId: 'cash',
  currency: 'INR',
  amount: 2_000_00,
  occurredAt: '2026-12-01T05:00:00Z',
  note: 'ATM',
};

function fakeRepo(accounts: Account[] = ACCOUNTS) {
  return {
    listAccounts: jest.fn(async () => accounts),
    getTransfer: jest.fn(async (id: string) => {
      if (id !== EXISTING.id) {
        throw new RangeError('Unknown transfer');
      }
      return EXISTING;
    }),
    addTransfer: jest.fn(async () => EXISTING),
    updateTransfer: jest.fn(async () => EXISTING),
    deleteTransfer: jest.fn(async () => {}),
  };
}

let mounted: ReactTestRenderer.ReactTestRenderer | undefined;
afterEach(async () => {
  await ReactTestRenderer.act(async () => mounted?.unmount());
  mounted = undefined;
});

async function mount(element: React.ReactElement) {
  await ReactTestRenderer.act(async () => {
    mounted = ReactTestRenderer.create(
      <ThemeProvider scheme="light">{element}</ThemeProvider>,
    );
  });
  const r = mounted as ReactTestRenderer.ReactTestRenderer;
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
  const group = (label: string) =>
    r.root.find(
      n =>
        n.props.accessibilityRole === 'radiogroup' &&
        n.props.accessibilityLabel === label &&
        typeof n.type === 'string',
    );
  /** Chip labels in a radiogroup, and which is selected. */
  const chips = (label: string) =>
    group(label)
      .findAll(
        n =>
          n.props.accessibilityRole === 'radio' &&
          typeof n.props.onPress === 'function',
      )
      .map(n => ({
        label: n.props.accessibilityLabel as string,
        selected: n.props.accessibilityState?.selected as boolean,
        press: n.props.onPress as () => void,
      }));
  const chip = (groupLabel: string, label: string) => {
    const found = chips(groupLabel).find(c => c.label === label);
    if (!found) {
      throw new Error(`No chip ${label} in ${groupLabel}`);
    }
    return found;
  };
  const act = (fn: () => unknown) =>
    ReactTestRenderer.act(async () => {
      fn();
    });
  return { r, text, byTestId, has, chips, chip, act };
}

describe('TransferView', () => {
  it('moves money from the bank to cash, in paise, dated now', async () => {
    const repo = fakeRepo();
    const onDone = jest.fn();
    const ui = await mount(
      <TransferView repository={repo} onDone={onDone} getNow={() => NOW} />,
    );
    // From defaults to the first non-card account.
    expect(ui.chip('From', 'Test Savings').selected).toBe(true);
    await ui.act(() =>
      ui.byTestId('transfer-amount').props.onChangeText('2,000.50'),
    );
    await ui.act(() => ui.chip('To', 'Cash').press());
    await ui.act(() =>
      ui.byTestId('transfer-note').props.onChangeText(' ATM '),
    );
    expect(ui.text()).toContain('Move ₹2,000.50');
    await ui.act(() => ui.byTestId('save-transfer').props.onPress());
    expect(repo.addTransfer).toHaveBeenCalledWith({
      fromAccountId: 'bank',
      toAccountId: 'cash',
      amount: 2_000_50,
      note: ' ATM ',
      occurredAt: NOW,
    });
    expect(onDone).toHaveBeenCalled();
  });

  it('never offers the From account as To, and swaps when From takes To', async () => {
    const ui = await mount(
      <TransferView repository={fakeRepo()} onDone={jest.fn()} />,
    );
    expect(ui.chips('To').map(c => c.label)).not.toContain('Test Savings');
    await ui.act(() => ui.chip('To', 'Cash').press());
    await ui.act(() => ui.chip('From', 'Cash').press());
    expect(ui.chips('To').map(c => c.label)).not.toContain('Cash');
    // The old From becomes To, so Move stays usable without re-picking.
    expect(ui.chip('To', 'Test Savings').selected).toBe(true);
    await ui.act(() => ui.byTestId('transfer-amount').props.onChangeText('10'));
    expect(
      ui.r.root.find(n => n.props.testID === 'save-transfer' && n.props.onPress)
        .props.disabled,
    ).toBe(false);
  });

  it('"Pay card bill" takes From from a bank first, then any non-card account', async () => {
    const [bank, cash, card] = ACCOUNTS;
    const withBank = await mount(
      <TransferView
        repository={fakeRepo([cash, card, bank])}
        onDone={jest.fn()}
        payCard
      />,
    );
    expect(withBank.chip('From', 'Test Savings').selected).toBe(true);
    await ReactTestRenderer.act(async () => mounted?.unmount());
    const noBank = await mount(
      <TransferView
        repository={fakeRepo([card, cash])}
        onDone={jest.fn()}
        payCard
      />,
    );
    expect(noBank.chip('From', 'Cash').selected).toBe(true);
    expect(noBank.chip('To', 'Test Card').selected).toBe(true);
  });

  it('saves once, however fast Save is tapped twice', async () => {
    const repo = fakeRepo();
    let finish!: () => void;
    repo.addTransfer.mockImplementationOnce(
      () =>
        new Promise<Transfer>(resolve => {
          finish = () => resolve(EXISTING);
        }),
    );
    const ui = await mount(
      <TransferView repository={repo} onDone={jest.fn()} />,
    );
    await ui.act(() => ui.byTestId('transfer-amount').props.onChangeText('10'));
    await ui.act(() => ui.chip('To', 'Cash').press());
    const save = ui.byTestId('save-transfer').props.onPress;
    // Same render, so the second tap still sees the button enabled.
    await ui.act(() => {
      save();
      save();
    });
    await ui.act(() => finish());
    expect(repo.addTransfer).toHaveBeenCalledTimes(1);
  });

  it('"Pay card bill" preselects the card owing the most and its full due', async () => {
    const repo = fakeRepo();
    const ui = await mount(
      <TransferView
        repository={repo}
        onDone={jest.fn()}
        payCard
        getNow={() => NOW}
      />,
    );
    expect(ui.chip('To', 'Test Card').selected).toBe(true);
    expect(ui.byTestId('transfer-amount').props.value).toBe('12345.50');
    // Labelled as Arth's estimate, not a statement balance (§6).
    expect(ui.text()).toContain(
      "Arth's estimate of what you owe on Test Card: ₹12,345.50",
    );
    await ui.act(() => ui.byTestId('save-transfer').props.onPress());
    expect(repo.addTransfer).toHaveBeenCalledWith(
      expect.objectContaining({
        fromAccountId: 'bank',
        toAccountId: 'card',
        amount: 12_345_50,
      }),
    );
  });

  it('warns, without blocking, about moving more than a balance or a card due', async () => {
    const ui = await mount(
      <TransferView repository={fakeRepo()} onDone={jest.fn()} />,
    );
    await ui.act(() => ui.chip('From', 'Cash').press());
    await ui.act(() => ui.chip('To', 'Other Card').press());
    await ui.act(() =>
      ui.byTestId('transfer-amount').props.onChangeText('500'),
    );
    expect(ui.has('transfer-warning-exceeds_balance')).toBe(true);
    expect(ui.has('transfer-warning-exceeds_card_due')).toBe(true);
    expect(ui.text()).toContain('more than the ₹300 Arth has for Cash');
    expect(ui.text()).toContain('It will show as a credit');
    expect(
      ui.r.root.find(n => n.props.testID === 'save-transfer' && n.props.onPress)
        .props.disabled,
    ).toBe(false);
  });

  it('refuses an account number in the note', async () => {
    const ui = await mount(
      <TransferView repository={fakeRepo()} onDone={jest.fn()} />,
    );
    await ui.act(() => ui.byTestId('transfer-amount').props.onChangeText('10'));
    await ui.act(() => ui.chip('To', 'Cash').press());
    await ui.act(() =>
      ui.byTestId('transfer-note').props.onChangeText('1234 5678 9012'),
    );
    expect(ui.text()).toContain('not an account or card number');
    expect(
      ui.r.root.find(n => n.props.testID === 'save-transfer' && n.props.onPress)
        .props.disabled,
    ).toBe(true);
  });

  it('edits a transfer, keeping its date, and deletes after confirming', async () => {
    const repo = fakeRepo();
    const onDone = jest.fn();
    const ui = await mount(
      <TransferView
        repository={repo}
        onDone={onDone}
        transferId="x1"
        getNow={() => NOW}
      />,
    );
    expect(ui.byTestId('transfer-amount').props.value).toBe('2000');
    expect(ui.byTestId('transfer-note').props.value).toBe('ATM');
    expect(ui.chip('To', 'Cash').selected).toBe(true);
    await ui.act(() => ui.chip('To', 'Test Card').press());
    await ui.act(() => ui.byTestId('save-transfer').props.onPress());
    expect(repo.updateTransfer).toHaveBeenCalledWith('x1', {
      fromAccountId: 'bank',
      toAccountId: 'card',
      amount: 2_000_00,
      note: 'ATM',
      occurredAt: EXISTING.occurredAt,
    });

    // After a save the screen closes; open it again to delete.
    await ReactTestRenderer.act(async () => mounted?.unmount());
    const again = await mount(
      <TransferView repository={repo} onDone={onDone} transferId="x1" />,
    );
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await again.act(() => again.byTestId('delete-transfer').props.onPress());
    const buttons = alert.mock.calls[0][2] ?? [];
    await again.act(() => buttons.find(b => b.text === 'Delete')?.onPress?.());
    expect(repo.deleteTransfer).toHaveBeenCalledWith('x1');
    alert.mockRestore();
  });

  it('says so when the transfer is gone, or there are fewer than two accounts', async () => {
    const gone = await mount(
      <TransferView
        repository={fakeRepo()}
        onDone={jest.fn()}
        transferId="missing"
      />,
    );
    expect(gone.text()).toContain('no longer available');
    await ReactTestRenderer.act(async () => mounted?.unmount());

    const single = await mount(
      <TransferView repository={fakeRepo([ACCOUNTS[0]])} onDone={jest.fn()} />,
    );
    expect(single.has('transfer-needs-accounts')).toBe(true);
  });

  it('offers to add an account when there are fewer than two', async () => {
    const onAddAccount = jest.fn();
    const ui = await mount(
      <TransferView
        repository={fakeRepo([ACCOUNTS[0]])}
        onDone={jest.fn()}
        onAddAccount={onAddAccount}
      />,
    );
    await ui.act(() => ui.byTestId('transfer-add-account').props.onPress());
    expect(onAddAccount).toHaveBeenCalled();
  });

  it('retries when the accounts fail to load', async () => {
    const repo = fakeRepo();
    repo.listAccounts.mockRejectedValueOnce(new Error('db'));
    const ui = await mount(
      <TransferView repository={repo} onDone={jest.fn()} />,
    );
    expect(ui.text()).toContain("Couldn't load your accounts");
    await ui.act(() => ui.byTestId('retry-transfer-load').props.onPress());
    expect(ui.has('save-transfer')).toBe(true);
  });

  it('shows an error and stays open when saving fails', async () => {
    const repo = fakeRepo();
    repo.addTransfer.mockRejectedValueOnce(new Error('disk full'));
    const onDone = jest.fn();
    const ui = await mount(<TransferView repository={repo} onDone={onDone} />);
    await ui.act(() => ui.byTestId('transfer-amount').props.onChangeText('10'));
    await ui.act(() => ui.chip('To', 'Cash').press());
    await ui.act(() => ui.byTestId('save-transfer').props.onPress());
    expect(ui.text()).toContain("Couldn't save");
    expect(onDone).not.toHaveBeenCalled();
  });
});
