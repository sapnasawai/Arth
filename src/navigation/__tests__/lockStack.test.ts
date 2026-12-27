import { screensToCloseOnLock } from '../lockStack';

describe('screensToCloseOnLock', () => {
  it('closes everything above the tabs', () => {
    expect(screensToCloseOnLock(['MainTabs'])).toBe(0);
    expect(screensToCloseOnLock(['MainTabs', 'AddExpense'])).toBe(1);
    expect(screensToCloseOnLock(['MainTabs', 'Accounts', 'EditAccount'])).toBe(
      2,
    );
  });

  it('keeps the current onboarding step', () => {
    expect(
      screensToCloseOnLock([
        'OnboardingWelcome',
        'OnboardingAccount',
        'OnboardingBudget',
      ]),
    ).toBe(0);
    // The capture disclosure is a modal above the steps: close only it.
    expect(
      screensToCloseOnLock([
        'OnboardingWelcome',
        'OnboardingAccount',
        'OnboardingBudget',
        'OnboardingCapture',
        'CaptureSetup',
      ]),
    ).toBe(1);
  });
});
