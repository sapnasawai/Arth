/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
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

function repoWith(transactions: Transaction[]): TransactionRepository {
  return {
    listTransactions: jest.fn(async () => transactions),
    getQuickAddDefaults: jest.fn(),
    addExpense: jest.fn(),
    getExpense: jest.fn(),
    updateExpense: jest.fn(),
    deleteExpense: jest.fn(),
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
  onEditExpense?: (id: string) => void,
) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">
        <TransactionsView
          repository={repository}
          getNow={() => NOW}
          onEditExpense={onEditExpense}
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
  return { r, text, search, labels };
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

  it('opens the editor when a spend is tapped, but not for income', async () => {
    const onEdit = jest.fn();
    const income: Transaction = {
      id: 'inc',
      accountId: 'cash',
      currency: 'INR',
      kind: 'income',
      amount: 100,
      occurredAt: '2026-12-12T05:00:00Z',
      source: 'Test Employer',
    };
    const { r } = await render(repoWith([...SAMPLE, income]), onEdit);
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
    expect(rowButton('Test Employer')).toHaveLength(0);
  });

  it('shows a friendly empty state for a brand-new user, without search', async () => {
    const { r, text } = await render(repoWith([]));
    expect(text()).toContain('No transactions yet');
    expect(
      r.root.findAll(n => n.props.testID === 'transactions-search'),
    ).toHaveLength(0);
  });
});
