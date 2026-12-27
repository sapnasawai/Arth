import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { OnboardingRepository } from '../../data/repositories/onboardingRepository';
import { decideFirstRun } from './firstRun';

/** `checking`: storage hasn't been read yet, so neither flow is shown. */
export type OnboardingStatus = 'checking' | 'onboarding' | 'main';

export interface OnboardingContextValue {
  status: OnboardingStatus;
  /** Leaves onboarding for the main app and remembers that it was finished. */
  finish(): Promise<void>;
  /** Decides again from storage, e.g. after "Delete all data". */
  recheck(): Promise<void>;
}

// Without a provider (screen tests, previews) the main app shows and the
// actions do nothing.
const OnboardingContext = createContext<OnboardingContextValue>({
  status: 'main',
  finish: async () => {},
  recheck: async () => {},
});

interface OnboardingProviderProps {
  repository: OnboardingRepository;
  children: ReactNode;
}

/**
 * Holds the first-run decision for the whole app. It is decided once at
 * start-up and then only on request (finish, recheck) — not every time an
 * account is added, or onboarding would end the moment its first step saved.
 */
export function OnboardingProvider({
  repository,
  children,
}: OnboardingProviderProps) {
  const [status, setStatus] = useState<OnboardingStatus>('checking');

  const recheck = useCallback(async () => {
    try {
      setStatus(decideFirstRun(await repository.getFirstRunFacts()));
    } catch {
      // Not logged (project rule: no storage errors in logs).
      setStatus(decideFirstRun(null));
    }
  }, [repository]);

  useEffect(() => {
    recheck();
  }, [recheck]);

  const finish = useCallback(async () => {
    try {
      await repository.markOnboardingDone();
    } catch {
      // Still leave onboarding: by now there's an account, so the next start
      // opens the main app anyway. The flag only matters if it's deleted.
    }
    setStatus('main');
  }, [repository]);

  const value = useMemo(
    () => ({ status, finish, recheck }),
    [status, finish, recheck],
  );
  return (
    <OnboardingContext.Provider value={value}>
      {children}
    </OnboardingContext.Provider>
  );
}

export function useOnboarding(): OnboardingContextValue {
  return useContext(OnboardingContext);
}
