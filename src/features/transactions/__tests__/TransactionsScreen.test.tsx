/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import type { TransferListItem } from '../../../core/transfers';
import type { Transaction } from '../../../core/types';
import type { TransactionRepository } from '../../../data/repositories/transactionRepository';
import { ThemeProvider } from '../../../ui';
import { TransactionsView } from '../screens/TransactionsScreen';

const NOW = '2026-12-12T08:30:00Z'; // Sat 12 Dec, 14:00 IST

const tx = (
  id: string,
  amount: number,
  occurredAt: string,
  merchant: string,
  categoryId: 'food' | 'transport' = 'food',
): Transaction => ({
  id,
  accountId: 'cash',
  currency: 'INR',
  kind: 'expense',
  amount,
  occurredAt,
  categoryId,
  merchant,
});

const SAMPLE = [
  tx('1', 20_00, '2026-12-12T06:00:00Z', 'Chai'),
  tx('2', 35_00, '2026-12-12T04:00:00Z', 'Transport', 'transport'), // saved without a note
  tx('3', 450_00, '2026-12-11T12:00:00Z', 'Test Grocer'),
  tx('4', 120_00, '2026-12-08T12:00:00Z', 'Test Cab Co', 'transport'),
];

const SALARY: Transaction = {
  id: 'inc',
  accountId: 'bank',
  currency: 'INR',
  kind: 'income',
  amount: 50_000_00,
  occurredAt: '2026-12-12T05:00:00Z',
  source: 'Test Employer',
};

function repoWith(transactions: Transaction[]): TransactionRepository {
  return {
    listTransactions: jest.fn(async () => transactions),
    getQuickAddDefaults: jest.fn(),
    addExpense: jest.fn(),
    getEditable: jest.fn(),
    updateExpense: jest.fn(),
    deleteExpense: jest.fn(),
    addIncome: jest.fn(),
    updateIncome: jest.fn(),
    deleteIncome: jest.fn(),
  };
}

let mounted: ReactTestRenderer.ReactTestRenderer | undefined;
// Unmount so the virtualised list's deferred layout work can't outlive the test.
afterEach(async () => {
  await ReactTestRenderer.act(async () => mounted?.unmount());
  mounted = undefined;
});

async function render(
  repository: TransactionRepository,
  onEditTransaction?: (id: string) => void,
  extra: Partial<React.ComponentProps<typeof TransactionsView>> = {},
) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">
        <TransactionsView
          repository={repository}
          getNow={() => NOW}
          onEditTransaction={onEditTransaction}
          {...extra}
        />
      </ThemeProvider>,
    );
  });
  mounted = r;
  const text = () =>
    r.root
      .findAllByType(Text)
      .map(t => [t.props.children].flat().join(''))
      .join('\n');
  const search = (value: string) =>
    ReactTestRenderer.act(async () => {
      r.root
        .find(
          n =>
            n.props.testID === 'transactions-search' &&
            typeof n.props.onChangeText === 'function',
        )
        .props.onChangeText(value);
    });
  const labels = () =>
    r.root
      .findAll(n => typeof n.props.accessibilityLabel === 'string')
      .map(n => n.props.accessibilityLabel as string);
  // Chips are radios; scope by the group label since "All" etc. could repeat.
  const chip = (label: string) =>
    r.root.find(
      n =>
        n.props.accessibilityRole === 'radio' &&
        n.props.accessibilityLabel === label &&
        typeof n.props.onPress === 'function',
    );
  const tap = (label: string) =>
    ReactTestRenderer.act(async () => chip(label).props.onPress());
  const chipLabels = () =>
    r.root
      .findAll(
        n =>
          n.props.accessibilityRole === 'radio' &&
          typeof n.props.onPress === 'function',
      )
      .map(n => n.props.accessibilityLabel as string);
  return { r, text, search, labels, chip, tap, chipLabels };
}

describe('TransactionsView', () => {
  it('groups by day with friendly headings and each day’s total', async () => {
    const { text, labels } = await render(repoWith(SAMPLE));
    const screen = text();

    expect(screen).toContain('Today');
    expect(screen).toContain('Yesterday');
    expect(screen).toContain('Tue, 8 Dec');
    expect(labels()).toContain('Today, spent ₹55'); // 20 + 35
    expect(labels()).toContain('Yesterday, spent ₹450');
  });

  it('does not repeat the category when a spend has no note', async () => {
    const { labels } = await render(repoWith(SAMPLE));
    // Title "Transport", category "Transport" → said once; date is in the header.
    expect(labels()).toContain('Transport, spent ₹35');
    expect(labels()).toContain('Chai, Food & dining, spent ₹20');
  });

  it('filters by search and says when nothing matches', async () => {
    const { text, search } = await render(repoWith(SAMPLE));

    await search('cab');
    expect(text()).toContain('Test Cab Co');
    expect(text()).not.toContain('Chai');

    await search('pizza');
    expect(text()).toContain('No matches');
  });

  it('opens the editor for spends and income, but not refunds', async () => {
    const onEdit = jest.fn();
    const refund: Transaction = {
      id: 'ref',
      accountId: 'cash',
      currency: 'INR',
      kind: 'refund',
      amount: 50_00,
      occurredAt: '2026-12-12T03:00:00Z',
      categoryId: 'shopping',
      merchant: 'Test Shop',
    };
    const { r } = await render(repoWith([...SAMPLE, SALARY, refund]), onEdit);
    const rowButton = (label: string) =>
      r.root.findAll(
        n =>
          n.props.accessibilityRole === 'button' &&
          typeof n.props.onPress === 'function' &&
          String(n.props.accessibilityLabel).startsWith(label),
      );

    await ReactTestRenderer.act(async () =>
      rowButton('Chai')[0].props.onPress(),
    );
    expect(onEdit).toHaveBeenCalledWith('1');
    await ReactTestRenderer.act(async () =>
      rowButton('Test Employer')[0].props.onPress(),
    );
    expect(onEdit).toHaveBeenCalledWith('inc');
    expect(rowButton('Test Shop')).toHaveLength(0);
  });

  it('shows income as money received, with the source as its name', async () => {
    const { labels } = await render(repoWith([...SAMPLE, SALARY]));
    expect(labels()).toContain('Test Employer, Income, received ₹50,000');
    // Income doesn't change the day's spend, but the header shows it too.
    expect(labels()).toContain('Today, spent ₹55, received ₹50,000');
  });

  it('shows a payday with no spending as +₹ received, not ₹0', async () => {
    const payday = { ...SALARY, occurredAt: '2026-12-10T05:00:00Z' };
    const { labels, text, tap } = await render(repoWith([...SAMPLE, payday]));
    expect(labels()).toContain('Thu, 10 Dec, received ₹50,000');
    expect(text()).toContain('+₹50,000');

    await tap('Spends');
    expect(labels()).not.toContain('Thu, 10 Dec, received ₹50,000');
    expect(labels()).toContain('Today, spent ₹55');
  });

  it('finds income by its source', async () => {
    const { text, search } = await render(repoWith([...SAMPLE, SALARY]));
    await search('employer');
    expect(text()).toContain('Test Employer');
    expect(text()).not.toContain('Chai');
  });

  it('filters to income only, with each day showing what came in', async () => {
    const { text, tap, labels } = await render(repoWith([...SAMPLE, SALARY]));
    await tap('Income');
    expect(text()).toContain('Test Employer');
    expect(text()).not.toContain('Chai');
    expect(labels()).toContain('Today, received ₹50,000'); // no spend amount
  });

  it('filters spends by category, offering only categories in use', async () => {
    const { text, tap, chipLabels } = await render(
      repoWith([...SAMPLE, SALARY]),
    );
    expect(chipLabels()).not.toContain('Transport'); // only under Spends

    await tap('Spends');
    expect(chipLabels()).toEqual(
      expect.arrayContaining(['All categories', 'Food & dining', 'Transport']),
    );
    expect(chipLabels()).not.toContain('Groceries');
    expect(text()).not.toContain('Test Employer');

    await tap('Transport');
    expect(text()).toContain('Test Cab Co');
    expect(text()).not.toContain('Chai');
  });

  it('drops a chosen category once nothing uses it any more', async () => {
    const transactions = [...SAMPLE];
    const repository = repoWith(transactions);
    const { r, text, tap, chip } = await render(repository);
    await tap('Spends');
    await tap('Transport');
    expect(text()).not.toContain('Chai');

    // Both transport spends deleted elsewhere; the list re-reads.
    (repository.listTransactions as jest.Mock).mockResolvedValue(
      SAMPLE.filter(t => t.kind !== 'income' && t.categoryId !== 'transport'),
    );
    await ReactTestRenderer.act(async () =>
      r.update(
        <ThemeProvider scheme="light">
          <TransactionsView
            repository={repository}
            getNow={() => NOW}
            refreshKey={1}
          />
        </ThemeProvider>,
      ),
    );
    expect(chip('All categories').props.accessibilityState.selected).toBe(true);
    expect(text()).toContain('Chai');
  });

  it('filters by IST month and combines with search', async () => {
    const november = tx('5', 99_00, '2026-11-30T18:29:00Z', 'Test Cab Co'); // 23:59 IST, 30 Nov
    const { text, tap, search, chipLabels } = await render(
      repoWith([...SAMPLE, november]),
    );
    expect(chipLabels()).toEqual(
      expect.arrayContaining(['All time', 'Dec', 'Nov']),
    );
    expect(chipLabels()).not.toContain('Oct'); // nothing logged then

    await tap('Nov');
    expect(text()).toContain('Mon, 30 Nov');
    expect(text()).not.toContain('Chai');

    await search('chai');
    expect(text()).toContain('Nothing matches “chai” with these filters.');
  });

  it('offers to clear filters when nothing matches', async () => {
    const { r, text, tap } = await render(repoWith(SAMPLE));
    await tap('Income');
    expect(text()).toContain('Nothing matches these filters.');

    const clear = r.root.find(
      n =>
        n.props.testID === 'clear-filters' &&
        typeof n.props.onPress === 'function',
    );
    await ReactTestRenderer.act(async () => clear.props.onPress());
    expect(text()).toContain('Chai');
  });

  it('keeps the same search field while typing (no remount, so focus stays)', async () => {
    const { r, search } = await render(repoWith(SAMPLE));
    const field = () =>
      r.root.find(
        n =>
          n.props.testID === 'transactions-search' &&
          typeof n.props.onChangeText === 'function',
      );
    const before = field();
    await search('c');
    await search('ca');
    expect(field()).toBe(before);
  });

  it('offers a Clear search button on Android only while there is a query', async () => {
    const { Platform } =
      jest.requireActual<typeof import('react-native')>('react-native');
    const original = Platform.OS;
    Platform.OS = 'android';
    try {
      const { r, search, text } = await render(repoWith(SAMPLE));
      const clear = () =>
        r.root.findAll(
          n =>
            n.props.accessibilityLabel === 'Clear search' &&
            typeof n.props.onPress === 'function',
        );
      expect(clear()).toHaveLength(0);
      await search('cab');
      expect(text()).not.toContain('Chai');
      await ReactTestRenderer.act(async () => clear()[0].props.onPress());
      expect(text()).toContain('Chai');
      expect(clear()).toHaveLength(0);
    } finally {
      Platform.OS = original;
    }
  });

  it('offers Try again when loading fails', async () => {
    const repo = repoWith(SAMPLE);
    (repo.listTransactions as jest.Mock).mockRejectedValueOnce(new Error('db'));
    const { r, text } = await render(repo);
    expect(text()).toContain("Couldn't load your transactions");
    const retry = r.root.find(
      n =>
        n.props.testID === 'retry-transactions' &&
        typeof n.props.onPress === 'function',
    );
    await ReactTestRenderer.act(async () => retry.props.onPress());
    expect(text()).toContain('Chai');
  });

  it('shows a friendly empty state for a brand-new user, without search', async () => {
    const { r, text } = await render(repoWith([]));
    expect(text()).toContain('No transactions yet');
    expect(
      r.root.findAll(n => n.props.testID === 'transactions-search'),
    ).toHaveLength(0);
  });
});

describe('TransactionsView with transfers (F1)', () => {
  // 13:30 IST today, between the chai and the cab.
  const ATM: TransferListItem = {
    id: 'x1',
    kind: 'transfer',
    fromAccountId: 'bank',
    toAccountId: 'cash',
    currency: 'INR',
    amount: 2_000_00,
    occurredAt: '2026-12-12T05:00:00Z',
    note: 'ATM',
    fromName: 'Test Savings',
    toName: 'Cash',
  };
  const transfers = { listTransfers: jest.fn(async () => [ATM]) };

  it('lists a transfer as a neutral row that is not in the day total', async () => {
    const { labels, text } = await render(repoWith(SAMPLE), undefined, {
      transfers,
    });
    expect(labels()).toContain(
      'Test Savings to Cash, Transfer, ATM, moved ₹2,000',
    );
    expect(text()).toContain('Test Savings → Cash');
    // Still only the chai and the cab: ₹20 + ₹35.
    expect(labels()).toContain('Today, spent ₹55');
  });

  it('shows transfers under All only, and finds them by account name', async () => {
    const { labels, tap, search } = await render(repoWith(SAMPLE), undefined, {
      transfers,
    });
    const hasRow = () => labels().some(l => l.startsWith('Test Savings to'));
    await tap('Spends');
    expect(hasRow()).toBe(false);
    await tap('Income');
    expect(hasRow()).toBe(false);
    await tap('All');
    expect(hasRow()).toBe(true);
    await search('savings');
    expect(hasRow()).toBe(true);
  });

  it('opens the transfer editor when tapped', async () => {
    const onEditTransfer = jest.fn();
    const { r } = await render(repoWith([]), undefined, {
      transfers,
      onEditTransfer,
    });
    // Only a transfer logged: the list isn't "empty".
    await ReactTestRenderer.act(async () =>
      r.root
        .find(
          n =>
            n.props.testID === 'transfer-row-x1' &&
            typeof n.props.onPress === 'function',
        )
        .props.onPress(),
    );
    expect(onEditTransfer).toHaveBeenCalledWith('x1');
  });
});
