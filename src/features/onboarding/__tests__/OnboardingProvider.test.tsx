/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import type {
  FirstRunFacts,
  OnboardingRepository,
} from '../../../data/repositories/onboardingRepository';
import {
  OnboardingProvider,
  useOnboarding,
  type OnboardingContextValue,
} from '../OnboardingProvider';

function fakeRepo(initial: FirstRunFacts) {
  let facts = initial;
  const repo = {
    getFirstRunFacts: jest.fn(async () => facts),
    markOnboardingDone: jest.fn(async () => {
      facts = { ...facts, onboardingDone: true };
    }),
  } satisfies OnboardingRepository;
  return { repo, set: (next: FirstRunFacts) => (facts = next) };
}

async function mount(repository: OnboardingRepository, timeoutMs?: number) {
  let latest!: OnboardingContextValue;
  function Probe() {
    latest = useOnboarding();
    return <Text>{latest.status}</Text>;
  }
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <OnboardingProvider repository={repository} timeoutMs={timeoutMs}>
        <Probe />
      </OnboardingProvider>,
    );
  });
  return { r, current: () => latest };
}

describe('OnboardingProvider', () => {
  it('starts in onboarding on a fresh install', async () => {
    const { repo } = fakeRepo({ accountCount: 0, onboardingDone: false });
    const { current } = await mount(repo);
    expect(current().status).toBe('onboarding');
  });

  it('opens the main app when there is already an account', async () => {
    const { repo } = fakeRepo({ accountCount: 2, onboardingDone: false });
    const { current } = await mount(repo);
    expect(current().status).toBe('main');
  });

  it('opens the main app if storage cannot be read', async () => {
    const { current } = await mount({
      getFirstRunFacts: jest.fn(async () => {
        throw new Error('db closed');
      }),
      markOnboardingDone: jest.fn(),
    });
    expect(current().status).toBe('main');
  });

  it('stays in onboarding when the first account is added, until finish', async () => {
    const { repo, set } = fakeRepo({ accountCount: 0, onboardingDone: false });
    const { current } = await mount(repo);
    set({ accountCount: 1, onboardingDone: false });
    // No recheck happens on its own: the budget step must still be reachable.
    expect(current().status).toBe('onboarding');

    await ReactTestRenderer.act(() => current().finish());
    expect(repo.markOnboardingDone).toHaveBeenCalledTimes(1);
    expect(current().status).toBe('main');
  });

  it('still leaves onboarding if saving the flag fails', async () => {
    const { current } = await mount({
      getFirstRunFacts: jest.fn(async () => ({
        accountCount: 0,
        onboardingDone: false,
      })),
      markOnboardingDone: jest.fn(async () => {
        throw new Error('disk full');
      }),
    });
    await ReactTestRenderer.act(() => current().finish());
    expect(current().status).toBe('main');
  });

  it('returns to onboarding when a recheck finds everything deleted', async () => {
    const { repo, set } = fakeRepo({ accountCount: 1, onboardingDone: true });
    const { current } = await mount(repo);
    expect(current().status).toBe('main');

    set({ accountCount: 0, onboardingDone: false }); // "Delete all data"
    await ReactTestRenderer.act(() => current().recheck());
    expect(current().status).toBe('onboarding');
  });

  it('opens the main app if the start-up read hangs, ignoring a late answer', async () => {
    let answer!: (facts: FirstRunFacts) => void;
    const { current } = await mount(
      {
        getFirstRunFacts: jest.fn(
          () => new Promise<FirstRunFacts>(resolve => (answer = resolve)),
        ),
        markOnboardingDone: jest.fn(),
      },
      20,
    );
    expect(current().status).toBe('checking');
    await ReactTestRenderer.act(
      () => new Promise<void>(resolve => setTimeout(resolve, 40)),
    );
    expect(current().status).toBe('main');

    // The database finally answers "fresh install": don't yank the screen.
    await ReactTestRenderer.act(async () =>
      answer({ accountCount: 0, onboardingDone: false }),
    );
    expect(current().status).toBe('main');
  });
});
