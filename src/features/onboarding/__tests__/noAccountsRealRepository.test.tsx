/**
 * @format
 */

import type { ReactElement } from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { migrate } from '../../../data/db/migrations';
import type { SqlDatabase } from '../../../data/db/SqlDatabase';
import { createAccountRepository } from '../../../data/repositories/accountRepository';
import type { PendingCapture } from '../../../data/repositories/captureRepository';
import { createTransactionRepository } from '../../../data/repositories/transactionRepository';
import { createNodeSqliteDatabase } from '../../../data/testing/nodeSqliteDatabase';
import { ThemeProvider } from '../../../ui';
import { ReviewCapturesView } from '../../capture/screens/ReviewCapturesScreen';
import { AddExpenseView } from '../../transactions/screens/AddExpenseScreen';

// The real repositories on an empty database (a fresh release install), not
// mocks: the guards must fire with what storage actually returns.

async function emptyDatabase() {
  const db: SqlDatabase = createNodeSqliteDatabase();
  await db.execute('PRAGMA foreign_keys = ON');
  await migrate(db);
  const getDb = async () => db;
  const countAccounts = async () =>
    Number((await db.execute('SELECT COUNT(*) AS n FROM accounts')).rows[0].n);
  return {
    transactions: createTransactionRepository(getDb),
    accounts: createAccountRepository(getDb),
    countAccounts,
  };
}

async function render(element: ReactElement) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">{element}</ThemeProvider>,
    );
  });
  const has = (id: string) =>
    r.root.findAll(n => n.props.testID === id).length > 0;
  const interactive = (id: string) =>
    r.root.find(
      n => n.props.testID === id && typeof n.props.onPress === 'function',
    );
  return { r, has, interactive };
}

const CAPTURE: PendingCapture = {
  id: 'c1',
  sourceApp: 'Google Pay',
  amount: 120_00,
  payee: 'Test Merchant',
  postedAt: '2026-12-25T07:55:00.000Z',
  possibleDuplicate: null,
};

describe('with no accounts (real repository, empty database)', () => {
  it('Add spend asks for an account and creates nothing behind the scenes', async () => {
    const { transactions, countAccounts } = await emptyDatabase();
    const onAddAccount = jest.fn();
    const { has } = await render(
      <AddExpenseView
        repository={transactions}
        onDone={jest.fn()}
        onAddAccount={onAddAccount}
      />,
    );
    expect(has('add-needs-account')).toBe(true);
    expect(has('add-account-first')).toBe(true);
    expect(has('amount-input')).toBe(false);
    expect(await countAccounts()).toBe(0);
  });

  it('Review payments blocks confirming until an account exists', async () => {
    const { transactions, accounts } = await emptyDatabase();
    const captures = {
      listPending: jest.fn(async () => [CAPTURE]),
      confirm: jest.fn(async () => {}),
      dismiss: jest.fn(async () => {}),
    };
    const onAddAccount = jest.fn();
    const element = (refreshKey: number) => (
      <ThemeProvider scheme="light">
        <ReviewCapturesView
          captures={captures}
          transactions={transactions}
          onAddAccount={onAddAccount}
          refreshKey={refreshKey}
        />
      </ThemeProvider>
    );
    const { r, has, interactive } = await render(
      <ReviewCapturesView
        captures={captures}
        transactions={transactions}
        onAddAccount={onAddAccount}
      />,
    );
    expect(has('review-needs-account')).toBe(true);
    expect(interactive('confirm-c1').props.disabled).toBe(true);
    // "Not a spend" still works without an account.
    expect(interactive('dismiss-c1').props.disabled).toBe(false);
    await ReactTestRenderer.act(async () =>
      interactive('add-account-first').props.onPress(),
    );
    expect(onAddAccount).toHaveBeenCalledTimes(1);

    // The user adds an account and comes back (the screen reloads on focus).
    await accounts.addAccount({ name: 'Test Bank', kind: 'bank', balance: 0 });
    await ReactTestRenderer.act(async () => r.update(element(1)));
    expect(has('review-needs-account')).toBe(false);
    expect(interactive('confirm-c1').props.disabled).toBe(false);
  });
});
