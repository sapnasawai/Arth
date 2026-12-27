import { Platform } from 'react-native';
import {
  createAppLock,
  isAppLockSupported,
  type LockKeychain,
} from '../security/appLock';

function asPlatform(os: 'ios' | 'android', version: number) {
  jest.replaceProperty(Platform, 'OS', os);
  jest.spyOn(Platform, 'Version', 'get').mockReturnValue(version as never);
}
afterEach(() => jest.restoreAllMocks());

function fakeKeychain(
  options: {
    canStore?: boolean;
    authenticates?: boolean;
    screenLock?: boolean;
  } = {},
) {
  const { canStore = true, authenticates = true, screenLock = true } = options;
  const store = new Set<string>();
  const keychain = {
    hasGenericPassword: jest.fn(async ({ service }: { service: string }) =>
      store.has(service),
    ),
    setGenericPassword: jest.fn(
      async (_u: string, _p: string, { service }: { service: string }) => {
        if (!canStore) {
          return false;
        }
        store.add(service);
        return { service, storage: 'test' };
      },
    ),
    getGenericPassword: jest.fn(async ({ service }: { service: string }) => {
      if (!authenticates) {
        throw new Error('User cancelled');
      }
      return store.has(service)
        ? { username: 'arth', password: 'locked', service }
        : false;
    }),
    resetGenericPassword: jest.fn(async ({ service }: { service: string }) =>
      store.delete(service),
    ),
    isPasscodeAuthAvailable: jest.fn(async () => screenLock),
  };
  return keychain as unknown as LockKeychain & typeof keychain;
}

describe('appLock', () => {
  it('turns on with biometrics-or-passcode protection and a confirming prompt', async () => {
    const keychain = fakeKeychain();
    const lock = createAppLock(keychain);
    expect(await lock.isEnabled()).toBe(false);
    expect(await lock.enable()).toBe('enabled');
    expect(await lock.isEnabled()).toBe(true);
    expect(keychain.setGenericPassword).toHaveBeenCalledWith(
      'arth',
      'locked',
      expect.objectContaining({
        accessControl: 'BiometryAnyOrDevicePasscode',
        accessible: 'WhenPasscodeSetThisDeviceOnly',
      }),
    );
    expect(keychain.getGenericPassword).toHaveBeenCalledWith(
      expect.objectContaining({
        authenticationPrompt: expect.objectContaining({
          title: 'Turn on app lock',
        }),
      }),
    );
  });

  it('refuses to turn on without a phone screen lock, even if the keychain would accept it', async () => {
    const keychain = fakeKeychain({ screenLock: false });
    const lock = createAppLock(keychain);
    expect(await lock.enable()).toBe('no_screen_lock');
    expect(keychain.setGenericPassword).not.toHaveBeenCalled();
    expect(await lock.isEnabled()).toBe(false);
  });

  it('reports a keychain that refuses to store the item', async () => {
    const lock = createAppLock(fakeKeychain({ canStore: false }));
    expect(await lock.enable()).toBe('no_screen_lock');
    expect(await lock.isEnabled()).toBe(false);
  });

  it('stays off if the confirming prompt is cancelled', async () => {
    const lock = createAppLock(fakeKeychain({ authenticates: false }));
    expect(await lock.enable()).toBe('cancelled');
    expect(await lock.isEnabled()).toBe(false);
  });

  it('unlocks only when the system prompt succeeds', async () => {
    const keychain = fakeKeychain();
    const lock = createAppLock(keychain);
    await lock.enable();
    expect(await lock.unlock()).toBe(true);
    keychain.getGenericPassword.mockRejectedValueOnce(new Error('cancelled'));
    expect(await lock.unlock()).toBe(false);
    expect(await lock.isEnabled()).toBe(true);
  });

  it('needs authentication to turn off', async () => {
    const keychain = fakeKeychain();
    const lock = createAppLock(keychain);
    await lock.enable();
    keychain.getGenericPassword.mockRejectedValueOnce(new Error('cancelled'));
    expect(await lock.disable()).toBe(false);
    expect(await lock.isEnabled()).toBe(true);
    expect(await lock.disable()).toBe(true);
    expect(await lock.isEnabled()).toBe(false);
  });

  it('on Android 11+, turns itself off if the phone screen lock was removed, instead of locking the owner out', async () => {
    asPlatform('android', 34);
    const keychain = fakeKeychain();
    const lock = createAppLock(keychain);
    await lock.enable();
    keychain.getGenericPassword.mockRejectedValueOnce(
      new Error('key invalidated'),
    );
    keychain.isPasscodeAuthAvailable.mockResolvedValueOnce(false);
    expect(await lock.unlock()).toBe(true);
    expect(await lock.isEnabled()).toBe(false);
  });

  it('never treats a failed prompt as an unlock on iOS', async () => {
    asPlatform('ios', 18);
    const keychain = fakeKeychain();
    const lock = createAppLock(keychain);
    await lock.enable();
    keychain.getGenericPassword.mockRejectedValueOnce(new Error('cancelled'));
    keychain.isPasscodeAuthAvailable.mockResolvedValueOnce(false);
    expect(await lock.unlock()).toBe(false);
    expect(await lock.isEnabled()).toBe(true);
  });

  it('lets the user in when there is no lock item at all', async () => {
    const lock = createAppLock(fakeKeychain());
    expect(await lock.unlock()).toBe(true);
  });

  it('is unavailable below Android 11, where the screen-lock check always fails', async () => {
    asPlatform('android', 29);
    const keychain = fakeKeychain();
    expect(await createAppLock(keychain).enable()).toBe('unsupported_android');
    expect(keychain.setGenericPassword).not.toHaveBeenCalled();
    expect(isAppLockSupported('android', 29)).toBe(false);
    expect(isAppLockSupported('android', 30)).toBe(true);
    expect(isAppLockSupported('ios', 15)).toBe(true);
  });
});
