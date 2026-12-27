import { decideFirstRun } from '../firstRun';

describe('decideFirstRun', () => {
  it('shows onboarding on a fresh install (no accounts, never finished)', () => {
    expect(decideFirstRun({ accountCount: 0, onboardingDone: false })).toBe(
      'onboarding',
    );
  });

  it('opens the main app once there is an account, even without the flag', () => {
    // e.g. killed after adding the account but before finishing, or seeded data.
    expect(decideFirstRun({ accountCount: 1, onboardingDone: false })).toBe(
      'main',
    );
    expect(decideFirstRun({ accountCount: 3, onboardingDone: true })).toBe(
      'main',
    );
  });

  it("doesn't send a user back through onboarding after deleting their only account", () => {
    expect(decideFirstRun({ accountCount: 0, onboardingDone: true })).toBe(
      'main',
    );
  });

  it('opens the main app when storage could not be read', () => {
    expect(decideFirstRun(null)).toBe('main');
  });
});
