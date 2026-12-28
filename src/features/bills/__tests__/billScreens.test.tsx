/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Alert, Text, type AlertButton } from 'react-native';
import type { BillsData } from '../../../data/repositories/billRepository';
import type { Expense } from '../../../data/repositories/transactionRepository';
import { ThemeProvider } from '../../../ui';
import { ordinal } from '../billText';
import { BillsView } from '../screens/BillsScreen';
import { EditBillView } from '../screens/EditBillScreen';
import { MarkBillPaidView } from '../screens/MarkBillPaidScreen';

// 15 Dec 2026, 14:00 IST. Synthetic data only.
const NOW = '2026-12-15T08:30:00Z';

const DATA: BillsData = {
  bills: [
    {
      id: 'rent',
      name: 'Test Rent',
      amount: 18_000_00,
      dueDay: 5,
      categoryId: 'rent',
    },
    {
      id: 'power',
      name: 'Test Power',
      amount: 1_200_00,
      dueDay: 10,
      categoryId: 'bills',
    },
    {
      id: 'phone',
      name: 'Test Phone',
      amount: 499_00,
      dueDay: 20,
      categoryId: 'bills',
    },
  ],
  payments: [
    {
      billId: 'power',
      month: '2026-12',
      transactionId: 't1',
      expected: 1_200_00,
      actual: 1_150_00,
    },
  ],
  accounts: [
    { id: 'cash', name: 'Cash', kind: 'cash', currency: 'INR', balance: 0 },
    { id: 'bank', name: 'Savings', kind: 'bank', currency: 'INR', balance: 0 },
  ],
};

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
  const chip = (label: string) =>
    r.root.find(
      n =>
        n.props.accessibilityRole === 'radio' &&
        n.props.accessibilityLabel === label &&
        n.props.onPress,
    );
  return { r, text, byTestId, act, chip };
}

describe('ordinal', () => {
  it.each([
    [1, '1st'],
    [2, '2nd'],
    [3, '3rd'],
    [4, '4th'],
    [11, '11th'],
    [12, '12th'],
    [13, '13th'],
    [21, '21st'],
    [22, '22nd'],
    [31, '31st'],
  ])('%p → %p', (day, expected) => {
    expect(ordinal(day)).toBe(expected);
  });
});

describe('BillsView', () => {
  it('shows each bill’s state, overdue first, and what is still set aside', async () => {
    const handlers = {
      onAdd: jest.fn(),
      onEdit: jest.fn(),
      onMarkPaid: jest.fn(),
      onUnmark: jest.fn(),
    };
    const { text, byTestId, act } = await mount(
      <BillsView data={DATA} now={NOW} {...handlers} />,
    );
    expect(text()).toContain(
      '₹18,499 held back from safe-to-spend for bills not marked paid.',
    );
    expect(text()).toContain('Not marked paid · was due on the 5th');
    expect(text()).toContain('Due in 5 days');
    expect(text()).toContain('Paid ₹1,150 · ₹50 less than expected');

    await act(() => byTestId('mark-paid-rent').props.onPress());
    expect(handlers.onMarkPaid).toHaveBeenCalledWith('rent');
    await act(() => byTestId('unmark-power').props.onPress());
    expect(handlers.onUnmark).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'paid' }),
    );
    await act(() => byTestId('add-bill').props.onPress());
    expect(handlers.onAdd).toHaveBeenCalled();
  });
});

describe('EditBillView', () => {
  const repo = () => ({
    getBillsData: jest.fn(async () => DATA),
    addBill: jest.fn(async () => DATA.bills[0]),
    updateBill: jest.fn(async () => {}),
    deleteBill: jest.fn(async () => {}),
  });

  it('adds a bill in paise with its due day and category', async () => {
    const repository = repo();
    const onDone = jest.fn();
    const { byTestId, act, chip } = await mount(
      <EditBillView repository={repository} onDone={onDone} />,
    );
    await act(() => byTestId('bill-name').props.onChangeText('Test Broadband'));
    await act(() => byTestId('bill-amount').props.onChangeText('799.50'));
    await act(() => byTestId('bill-due-day').props.onChangeText('31'));
    await act(() => chip('Bills & utilities').props.onPress());
    await act(() => byTestId('save-bill').props.onPress());
    expect(repository.addBill).toHaveBeenCalledWith({
      name: 'Test Broadband',
      amount: 799_50,
      dueDay: 31,
      categoryId: 'bills',
    });
    expect(onDone).toHaveBeenCalled();
  });

  it('refuses a due day outside 1–31', async () => {
    const { r, byTestId, act, text } = await mount(
      <EditBillView repository={repo()} onDone={jest.fn()} />,
    );
    await act(() => byTestId('bill-name').props.onChangeText('Test'));
    await act(() => byTestId('bill-amount').props.onChangeText('100'));
    await act(() => byTestId('bill-due-day').props.onChangeText('32'));
    expect(text()).toContain('Enter a day from 1 to 31');
    expect(
      r.root.find(n => n.props.testID === 'save-bill' && n.props.onPress).props
        .disabled,
    ).toBe(true);
  });

  it('prefills an existing bill and saves changes', async () => {
    const repository = repo();
    const { byTestId, act } = await mount(
      <EditBillView repository={repository} billId="rent" onDone={jest.fn()} />,
    );
    expect(byTestId('bill-amount').props.value).toBe('18000');
    await act(() => byTestId('bill-amount').props.onChangeText('19000'));
    await act(() => byTestId('save-bill').props.onPress());
    expect(repository.updateBill).toHaveBeenCalledWith(
      'rent',
      expect.objectContaining({ amount: 19_000_00, dueDay: 5 }),
    );
  });
});

describe('MarkBillPaidView', () => {
  const logged: Expense = {
    id: 'e1',
    accountId: 'bank',
    currency: 'INR',
    kind: 'expense',
    amount: 18_000_00,
    categoryId: 'rent',
    merchant: 'Rent',
    occurredAt: '2026-12-04T05:00:00Z',
  };
  const repo = (candidates: Expense[] = []) => ({
    getBillsData: jest.fn(async () => DATA),
    listLinkCandidates: jest.fn(async () => candidates),
    markPaidWithNewSpend: jest.fn(async () => {}),
    markPaidWithExisting: jest.fn(async () => {}),
  });

  it('warns that a card-bill "bill" double counts, and offers a transfer instead', async () => {
    const cardBill = {
      ...DATA,
      bills: [
        {
          id: 'cc',
          name: 'Test Credit Card bill',
          amount: 5_000_00,
          dueDay: 18,
          categoryId: 'bills' as const,
        },
      ],
    };
    const repository = {
      ...repo(),
      getBillsData: jest.fn(async () => cardBill),
    };
    const onRecordAsTransfer = jest.fn();
    const ui = await mount(
      <MarkBillPaidView
        repository={repository}
        billId="cc"
        onDone={jest.fn()}
        getNow={() => NOW}
        onRecordAsTransfer={onRecordAsTransfer}
      />,
    );
    expect(ui.text()).toContain('counts it twice');
    await ui.act(() => ui.byTestId('record-as-transfer').props.onPress());
    expect(onRecordAsTransfer).toHaveBeenCalled();
    // Rent isn't a card bill: no warning.
    const rent = await mount(
      <MarkBillPaidView
        repository={repo()}
        billId="rent"
        onDone={jest.fn()}
        getNow={() => NOW}
        onRecordAsTransfer={jest.fn()}
      />,
    );
    expect(rent.text()).not.toContain('counts it twice');
  });

  it('records a payment from the bank by default, prefilled with the expected amount', async () => {
    const repository = repo();
    const { byTestId, act, text } = await mount(
      <MarkBillPaidView
        repository={repository}
        billId="rent"
        onDone={jest.fn()}
        getNow={() => NOW}
      />,
    );
    expect(byTestId('paid-amount').props.value).toBe('18000');
    await act(() => byTestId('paid-amount').props.onChangeText('17500'));
    expect(text()).toContain('₹500 less than expected');
    await act(() => byTestId('record-payment').props.onPress());
    expect(repository.markPaidWithNewSpend).toHaveBeenCalledWith('rent', {
      amount: 17_500_00,
      accountId: 'bank',
      month: '2026-12',
    });
  });

  it('links a spend already logged so it counts once', async () => {
    const repository = repo([logged]);
    const onDone = jest.fn();
    const { byTestId, act, text } = await mount(
      <MarkBillPaidView
        repository={repository}
        billId="rent"
        onDone={onDone}
        getNow={() => NOW}
      />,
    );
    expect(text()).toContain('Already logged it?');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await act(() => byTestId('link-e1').props.onPress());
    // Asks first: a stray tap on a card shouldn't mark the bill paid.
    expect(repository.markPaidWithExisting).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] as AlertButton[];
    const confirm = buttons.find(b => b.text === 'Mark paid');
    await act(() => confirm?.onPress?.());
    alert.mockRestore();
    expect(repository.markPaidWithExisting).toHaveBeenCalledWith(
      'rent',
      'e1',
      '2026-12',
    );
    expect(onDone).toHaveBeenCalled();
  });

  it('explains that a new payment needs an account when there is none', async () => {
    const onAddAccount = jest.fn();
    const repository = {
      ...repo([logged]),
      getBillsData: jest.fn(async () => ({ ...DATA, accounts: [] })),
    };
    const { r, byTestId, act, text } = await mount(
      <MarkBillPaidView
        repository={repository}
        billId="rent"
        onDone={jest.fn()}
        getNow={() => NOW}
        onAddAccount={onAddAccount}
      />,
    );
    expect(text()).toContain('Add an account first');
    expect(
      r.root.findAll(n => n.props.testID === 'record-payment'),
    ).toHaveLength(0);
    // Linking a spend already logged still works without an account.
    expect(byTestId('link-e1')).toBeTruthy();
    await act(() => byTestId('add-account-first').props.onPress());
    expect(onAddAccount).toHaveBeenCalled();
  });

  it("asks which month when last month's bill was never marked, and sends the choice", async () => {
    const repository = repo();
    const { byTestId, act, chip, text } = await mount(
      <MarkBillPaidView
        repository={repository}
        billId="rent"
        onDone={jest.fn()}
        getNow={() => NOW}
      />,
    );
    expect(text()).toContain('Which month is this payment for?');
    expect(chip("Dec's bill").props.accessibilityState.selected).toBe(true);
    await act(() => chip("Nov's bill").props.onPress());
    await act(() => byTestId('record-payment').props.onPress());
    expect(repository.markPaidWithNewSpend).toHaveBeenCalledWith(
      'rent',
      expect.objectContaining({ month: '2026-11' }),
    );
  });

  it("doesn't ask when last month's bill was already marked paid", async () => {
    const repository = {
      ...repo(),
      getBillsData: jest.fn(async () => ({
        ...DATA,
        payments: [
          ...DATA.payments,
          {
            billId: 'rent',
            month: '2026-11',
            transactionId: 'tn',
            expected: 18_000_00,
            actual: 18_000_00,
          },
        ],
      })),
    };
    const { text } = await mount(
      <MarkBillPaidView
        repository={repository}
        billId="rent"
        onDone={jest.fn()}
        getNow={() => NOW}
      />,
    );
    expect(text()).not.toContain('Which month is this payment for?');
  });
});
