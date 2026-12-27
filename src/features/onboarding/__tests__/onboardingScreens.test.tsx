/**
 * @format
 */

import type { ReactElement } from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import type { AccountRepository } from '../../../data/repositories/accountRepository';
import type { BudgetRepository } from '../../../data/repositories/budgetRepository';
import { ThemeProvider } from '../../../ui';
import { OnboardingAccountView } from '../screens/OnboardingAccountScreen';
import { OnboardingBudgetView } from '../screens/OnboardingBudgetScreen';
import { OnboardingCaptureView } from '../screens/OnboardingCaptureScreen';
import { WelcomeView } from '../screens/WelcomeScreen';

async function render(element: ReactElement) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="dark">{element}</ThemeProvider>,
    );
  });
  const interactive = (id: string) =>
    r.root.find(
      n =>
        n.props.testID === id &&
        (typeof n.props.onPress === 'function' ||
          typeof n.props.onChangeText === 'function'),
    );
  return {
    r,
    has: (id: string) => r.root.findAll(n => n.props.testID === id).length > 0,
    press: (id: string) =>
      ReactTestRenderer.act(async () => interactive(id).props.onPress()),
    type: (id: string, value: string) =>
      ReactTestRenderer.act(async () =>
        interactive(id).props.onChangeText(value),
      ),
    isDisabled: (id: string) => {
      const props = interactive(id).props;
      return props.disabled === true || props.accessibilityState?.disabled;
    },
    text: () =>
      r.root
        .findAllByType(Text)
        .map(t => [t.props.children].flat().join(''))
        .join('\n'),
  };
}

describe('WelcomeView', () => {
  it('explains the privacy promise and starts setup', async () => {
    const onStart = jest.fn();
    const { text, press } = await render(<WelcomeView onStart={onStart} />);
    expect(text()).toContain('Welcome to Arth');
    expect(text()).toContain('on this phone only, encrypted');
    expect(text()).toContain('No sign-up');
    await press('onboarding-start');
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});

function fakeAccounts() {
  return {
    listAccounts: jest.fn(async () => []),
    addAccount: jest.fn(async input => ({
      id: 'acc-test',
      currency: 'INR' as const,
      ...input,
    })),
    updateAccount: jest.fn(async () => {}),
    deleteAccount: jest.fn(async () => {}),
  } satisfies AccountRepository;
}

describe('OnboardingAccountView', () => {
  it('adds the first account in paise and moves on', async () => {
    const repo = fakeAccounts();
    const onContinue = jest.fn();
    const { type, press, isDisabled, has } = await render(
      <OnboardingAccountView repository={repo} onContinue={onContinue} />,
    );
    expect(has('onboarding-account')).toBe(true);
    expect(isDisabled('save-account')).toBe(true);

    await type('account-name', 'Test Salary Account');
    await type('account-balance', '12,345.50');
    await press('save-account');

    expect(repo.addAccount).toHaveBeenCalledWith({
      name: 'Test Salary Account',
      kind: 'bank',
      balance: 1234550,
    });
    expect(onContinue).toHaveBeenCalledTimes(1);
    // Coming back (Back from the budget step) shows what was done.
    expect(has('onboarding-account-added')).toBe(true);
  });

  it('rejects an account number as the name, like Settings → Accounts', async () => {
    const repo = fakeAccounts();
    const { type, isDisabled, text } = await render(
      <OnboardingAccountView repository={repo} onContinue={jest.fn()} />,
    );
    await type('account-name', '000000000000');
    expect(isDisabled('save-account')).toBe(true);
    expect(text()).toContain('Use a nickname, not an account or card number');
  });

  it('offers to add another account with a fresh form', async () => {
    const repo = fakeAccounts();
    const onContinue = jest.fn();
    const { type, press, has } = await render(
      <OnboardingAccountView repository={repo} onContinue={onContinue} />,
    );
    await type('account-name', 'Cash');
    await press('save-account');
    await press('onboarding-account-another');
    expect(has('onboarding-account')).toBe(true);

    await type('account-name', 'Test Wallet');
    await press('save-account');
    expect(repo.addAccount).toHaveBeenCalledTimes(2);
    // Only the first save moves on by itself; later ones wait for Continue.
    expect(onContinue).toHaveBeenCalledTimes(1);
    await press('onboarding-account-continue');
    expect(onContinue).toHaveBeenCalledTimes(2);
  });
});

function fakeBudgets() {
  return {
    getBudgetData: jest.fn(async () => ({
      monthlyBudget: null,
      categoryLimits: {},
      transactions: [],
      recurringBills: [],
      billPayments: [],
    })),
    setMonthlyBudget: jest.fn(async () => {}),
    setCategoryLimit: jest.fn(async () => {}),
  } satisfies Pick<
    BudgetRepository,
    'getBudgetData' | 'setMonthlyBudget' | 'setCategoryLimit'
  >;
}

describe('OnboardingBudgetView', () => {
  it('saves a monthly budget in paise, then moves on', async () => {
    const repo = fakeBudgets();
    const onNext = jest.fn();
    const { type, press } = await render(
      <OnboardingBudgetView repository={repo} onNext={onNext} />,
    );
    await type('budget-amount-input', '25000');
    await press('save-budget');
    expect(repo.setMonthlyBudget).toHaveBeenCalledWith(2500000);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('can be skipped without saving anything', async () => {
    const repo = fakeBudgets();
    const onNext = jest.fn();
    const { press } = await render(
      <OnboardingBudgetView repository={repo} onNext={onNext} />,
    );
    await press('onboarding-budget-skip');
    expect(repo.setMonthlyBudget).not.toHaveBeenCalled();
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});

describe('OnboardingCaptureView', () => {
  it('links to the capture setup screen, or finishes', async () => {
    const onSetUp = jest.fn();
    const onFinish = jest.fn();
    const { press } = await render(
      <OnboardingCaptureView
        granted={false}
        onSetUp={onSetUp}
        onFinish={onFinish}
      />,
    );
    await press('onboarding-capture-set-up');
    expect(onSetUp).toHaveBeenCalledTimes(1);
    await press('onboarding-finish');
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('only offers to finish once access is granted', async () => {
    const { has, text } = await render(
      <OnboardingCaptureView
        granted
        onSetUp={jest.fn()}
        onFinish={jest.fn()}
      />,
    );
    expect(has('onboarding-capture-set-up')).toBe(false);
    expect(text()).toContain('Automatic capture is on');
    expect(has('onboarding-finish')).toBe(true);
  });
});
