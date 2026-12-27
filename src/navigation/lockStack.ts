import type { RootStackParamList } from './types';

/**
 * Routes that form the base of the stack: the tabs, or the onboarding steps
 * that replace them on first run. Locking keeps these and closes what's above.
 */
const BASE_ROUTES: ReadonlySet<keyof RootStackParamList> = new Set([
  'MainTabs',
  'OnboardingWelcome',
  'OnboardingAccount',
  'OnboardingBudget',
  'OnboardingCapture',
]);

/**
 * How many screens to pop when the app locks: everything above the base
 * routes. With the tabs that is all of them (as before); in onboarding it
 * keeps the current step, so locking doesn't send the user back to Welcome
 * (and invite adding the same account twice).
 */
export function screensToCloseOnLock(routeNames: readonly string[]): number {
  const firstAbove = routeNames.findIndex(
    name => !BASE_ROUTES.has(name as keyof RootStackParamList),
  );
  return firstAbove === -1 ? 0 : routeNames.length - firstAbove;
}
