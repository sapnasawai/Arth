/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import { ThemeProvider } from '../../../ui';
import type { DashboardRepository } from '../api/DashboardRepository';
import { DashboardView } from '../screens/DashboardScreen';

// 12 Dec 2026, 14:00 IST.
const NOW = '2026-12-12T08:30:00Z';

const nothing: DashboardRepository = {
  getDashboardData: async () => ({
    accounts: [],
    transactions: [],
    monthlyBudget: 0,
    recurringBills: [],
    billPayments: [],
  }),
};

describe('DashboardView for a brand-new user', () => {
  it('reads sensibly with no accounts, spends or budget', async () => {
    const onOpenAccounts = jest.fn();
    const onAddAccount = jest.fn();
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = ReactTestRenderer.create(
        <ThemeProvider scheme="light">
          <DashboardView
            repository={nothing}
            getNow={() => NOW}
            onSeeAllTransactions={jest.fn()}
            onOpenAccounts={onOpenAccounts}
            onAddAccount={onAddAccount}
          />
        </ThemeProvider>,
      );
    });
    const text = r.root
      .findAllByType(Text)
      .map(t => [t.props.children].flat().join(''))
      .join('\n');

    expect(text).toContain('Add your first account');
    expect(text).not.toContain('Across 0 accounts');
    expect(text).toContain('Set a monthly budget');
    expect(text).toContain('Log your first spend with “+ Add”');
    expect(text).toContain('Your spending per month will build up here');
    expect(text).not.toMatch(/NaN|Infinity|undefined|−₹0|-₹0/);
    expect(text).not.toContain('average');

    // The balance card's prompt opens "add account", as its label says.
    const prompt = r.root.find(
      n =>
        n.props.testID === 'balance-add-account' &&
        typeof n.props.onPress === 'function',
    );
    // No real-looking balance for a user with no accounts.
    const promptText = prompt
      .findAllByType(Text)
      .map(t => [t.props.children].flat().join(''))
      .join('\n');
    expect(promptText).not.toContain('₹');
    expect(prompt.props.accessibilityLabel).toBe(
      'No accounts yet. Add an account',
    );
    await ReactTestRenderer.act(async () => prompt.props.onPress());
    expect(onAddAccount).toHaveBeenCalledTimes(1);
    expect(onOpenAccounts).not.toHaveBeenCalled();
  });
});
