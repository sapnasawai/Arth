/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import type { TransferListItem } from '../../../core/transfers';
import type { Transaction } from '../../../core/types';
import { ThemeProvider } from '../../../ui';
import { Icon } from '../../../ui/icons/Icon';
import { IconTile } from '../../../ui/primitives/IconTile';
import { TransferRow } from '../../transfers/components/TransferRow';
import { TransactionRow } from '../components/TransactionRow';

async function render(element: React.ReactElement) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">{element}</ThemeProvider>,
    );
  });
  return r;
}

const spend: Transaction = {
  id: 's1',
  accountId: 'cash',
  currency: 'INR',
  kind: 'expense',
  amount: 120_00,
  occurredAt: '2026-12-12T06:00:00Z',
  categoryId: 'food',
  merchant: 'Test Chai Stall',
};

const income: Transaction = {
  id: 'i1',
  accountId: 'bank',
  currency: 'INR',
  kind: 'income',
  amount: 50_000_00,
  occurredAt: '2026-12-12T05:00:00Z',
  source: 'Test Employer',
};

const transfer: TransferListItem = {
  id: 't1',
  kind: 'transfer',
  fromAccountId: 'bank',
  toAccountId: 'cash',
  fromName: 'Test Bank',
  toName: 'Cash',
  currency: 'INR',
  amount: 2_000_00,
  occurredAt: '2026-12-12T07:00:00Z',
  note: null,
};

const tile = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.findByType(IconTile).props;

describe('list row markers', () => {
  it('marks a spend with its category icon', async () => {
    const r = await render(<TransactionRow transaction={spend} />);
    expect(tile(r)).toMatchObject({ name: 'utensils' });
    expect(r.root.findByType(Icon).props.tone).toBe('accent');
  });

  it('marks income with an arrow in and a "+" amount', async () => {
    const r = await render(<TransactionRow transaction={income} />);
    expect(tile(r)).toMatchObject({ name: 'arrow-down-left' });
    const plus = r.root.find(n => n.type === Text && n.props.children === '+');
    expect(plus).toBeTruthy();
  });

  it('keeps transfers neutral, with the transfer icon', async () => {
    const r = await render(<TransferRow transfer={transfer} />);
    expect(tile(r)).toMatchObject({ name: 'transfer', tone: 'neutral' });
  });
});
