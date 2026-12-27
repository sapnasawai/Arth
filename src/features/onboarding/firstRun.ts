import type { FirstRunFacts } from '../../data/repositories/onboardingRepository';

export type FirstRunDecision = 'onboarding' | 'main';

/**
 * Show onboarding only when there are no accounts AND the user hasn't
 * finished it before.
 *
 * - Accounts are the main signal, because nothing works without one and a
 *   count can't drift from reality the way a flag on its own can (e.g. a
 *   restored or seeded database with data but no flag still opens on Home).
 * - The flag stops a user who deletes their only (unused) account from being
 *   sent back through the welcome screens; Home's empty states guide them.
 * - "Delete all data" removes both, so onboarding returns.
 *
 * `null` means storage couldn't be read: open the main app, whose screens
 * have their own error and retry states. Onboarding couldn't save anyway.
 */
export function decideFirstRun(facts: FirstRunFacts | null): FirstRunDecision {
  if (facts === null) {
    return 'main';
  }
  return facts.accountCount === 0 && !facts.onboardingDone
    ? 'onboarding'
    : 'main';
}
