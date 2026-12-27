/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { AppState, Text } from 'react-native';
import { ThemeProvider } from '../../../ui';
import { AppLockGate, RELOCK_AFTER_MS } from '../AppLockGate';

type Listener = (state: string) => void;
let listeners: Listener[] = [];
beforeEach(() => {
  listeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((
    _: string,
    fn: Listener,
  ) => {
    listeners.push(fn);
    return { remove: () => undefined };
  }) as never);
});
afterEach(() => jest.restoreAllMocks());

const emit = (state: string) =>
  ReactTestRenderer.act(async () => {
    for (const fn of listeners) {
      await fn(state);
    }
  });

async function mount(
  enabled: boolean | 'error',
  unlockResults: boolean[],
  clock = () => 0,
  onLock = jest.fn(),
) {
  const lock = {
    isEnabled: jest.fn(async () => {
      if (enabled === 'error') {
        throw new Error('keychain unavailable');
      }
      return enabled;
    }),
    unlock: jest.fn(async () => unlockResults.shift() ?? false),
  };
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">
        <AppLockGate lock={lock} clock={clock} onLock={onLock}>
          <Text>Secret balance</Text>
        </AppLockGate>
      </ThemeProvider>,
    );
  });
  const has = (id: string) =>
    r.root.findAll(n => n.props.testID === id).length > 0;
  const showsApp = () =>
    r.root.findAllByType(Text).some(t => t.props.children === 'Secret balance');
  return { r, lock, has, showsApp };
}

describe('AppLockGate', () => {
  it('shows the app straight away when the lock is off', async () => {
    const { has, showsApp, lock } = await mount(false, []);
    expect(showsApp()).toBe(true);
    expect(has('lock-screen')).toBe(false);
    expect(lock.unlock).not.toHaveBeenCalled();
  });

  it('prompts at launch and never renders the app until unlocked', async () => {
    const { r, has, showsApp, lock } = await mount(true, [false, true]);
    expect(lock.unlock).toHaveBeenCalledTimes(1);
    expect(has('lock-screen')).toBe(true);
    expect(showsApp()).toBe(false);
    await ReactTestRenderer.act(async () =>
      r.root
        .find(n => n.props.testID === 'unlock' && n.props.onPress)
        .props.onPress(),
    );
    expect(has('lock-screen')).toBe(false);
    expect(showsApp()).toBe(true);
  });

  it('covers the screen while inactive, for the app switcher', async () => {
    const { has } = await mount(false, []);
    await emit('inactive');
    expect(has('privacy-cover')).toBe(true);
    await emit('active');
    expect(has('privacy-cover')).toBe(false);
  });

  it('relocks only after being away longer than the grace period', async () => {
    let now = 0;
    const { has, lock } = await mount(true, [true, true], () => now);
    expect(has('lock-screen')).toBe(false);

    await emit('background');
    now = RELOCK_AFTER_MS - 1;
    await emit('active');
    expect(has('lock-screen')).toBe(false);

    await emit('background');
    now += RELOCK_AFTER_MS + 1;
    await emit('active');
    expect(lock.unlock).toHaveBeenCalledTimes(2);
  });

  it('relocks if the clock was set back while away, and closes screens above the tabs', async () => {
    let now = 100_000;
    const onLock = jest.fn();
    const { has } = await mount(true, [true, false], () => now, onLock);
    await emit('background');
    now = 50_000; // clock moved backwards
    await emit('active');
    expect(has('lock-screen')).toBe(true);
    expect(onLock).toHaveBeenCalled();
  });

  it('fails closed when the lock state cannot be read', async () => {
    const { has, showsApp, lock } = await mount('error', [false]);
    expect(lock.unlock).toHaveBeenCalled();
    expect(has('lock-screen')).toBe(true);
    expect(showsApp()).toBe(false);
  });
});
