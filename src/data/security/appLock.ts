import { Platform } from 'react-native';
import * as Keychain from 'react-native-keychain';

const SERVICE = 'in.arthapp.app.app-lock';

/** What the lock uses from the keychain; injectable for tests. */
export interface LockKeychain {
  hasGenericPassword: typeof Keychain.hasGenericPassword;
  setGenericPassword: typeof Keychain.setGenericPassword;
  getGenericPassword: typeof Keychain.getGenericPassword;
  resetGenericPassword: typeof Keychain.resetGenericPassword;
  isPasscodeAuthAvailable: typeof Keychain.isPasscodeAuthAvailable;
}

export type EnableResult =
  | 'enabled'
  | 'no_screen_lock'
  | 'unsupported_android'
  | 'cancelled';

/**
 * The keychain library can only detect a screen lock on Android 11 (API 30)
 * and later; below that its check is always false. App lock is therefore
 * Android 11+ (and any iOS version).
 */
export function isAppLockSupported(
  os: string = Platform.OS,
  version: number | string = Platform.Version,
): boolean {
  return os !== 'android' || Number(version) >= 30;
}

/**
 * Local app lock (MVP §5.1, owner decision "Option A").
 *
 * "The lock is on" is itself a keychain item that only Face ID, fingerprint or
 * the phone's own PIN can open (BIOMETRY_ANY_OR_DEVICE_PASSCODE), stored
 * "when passcode set, this device only". Unlocking means reading that item,
 * so the system prompt has to succeed. Nothing here is a secret Arth checks
 * itself, and nothing is stored in plain settings.
 *
 * Limitation (recorded in SECURITY_BASELINE): this gates the UI. The database
 * key is not biometry-bound, so background capture keeps working.
 */
export function createAppLock(keychain: LockKeychain = Keychain) {
  const prompt = (title: string) => ({
    service: SERVICE,
    authenticationPrompt: { title, cancel: 'Cancel' },
  });

  return {
    isEnabled(): Promise<boolean> {
      // Checks presence only; never shows a prompt.
      return keychain.hasGenericPassword({ service: SERVICE });
    },

    /** Turns the lock on, then asks once so the user knows it works. */
    async enable(): Promise<EnableResult> {
      if (!isAppLockSupported()) {
        return 'unsupported_android';
      }
      // Without a phone PIN/biometrics, Android's keychain stores the item
      // *without* authentication, so the lock would protect nothing. Found on
      // the emulator: it silently "succeeded" with no prompt.
      if (!(await keychain.isPasscodeAuthAvailable().catch(() => false))) {
        return 'no_screen_lock';
      }
      let saved: false | object;
      try {
        saved = await keychain.setGenericPassword('arth', 'locked', {
          service: SERVICE,
          accessControl:
            Keychain.ACCESS_CONTROL.BIOMETRY_ANY_OR_DEVICE_PASSCODE,
          accessible: Keychain.ACCESSIBLE.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
        });
      } catch {
        saved = false;
      }
      if (!saved) {
        // Typically: the phone has no PIN, pattern or password set.
        return 'no_screen_lock';
      }
      if (!(await this.unlock('Turn on app lock'))) {
        await keychain.resetGenericPassword({ service: SERVICE });
        return 'cancelled';
      }
      return 'enabled';
    },

    /**
     * Shows the system prompt. True if the user authenticated, or if there is
     * no lock item at all (nothing to protect: the lock is off).
     */
    async unlock(title = 'Unlock Arth'): Promise<boolean> {
      try {
        // Resolves with the item once the prompt succeeds, or with `false`
        // when there's no item (the lock is off). A cancelled or failed
        // prompt throws, so reaching this line means: let the user in.
        await keychain.getGenericPassword(prompt(title));
        return true;
      } catch {
        // If the phone's screen lock was removed, Android invalidates the
        // protected key and Arth could never be unlocked again. Removing a
        // screen lock already needs the phone's own PIN, so treat that as the
        // owner turning the lock off. Otherwise: cancelled or failed, stay locked.
        // Android 11+ only: there the check is reliable. (On iOS, removing the
        // passcode deletes the item itself, so this path isn't needed.)
        if (
          Platform.OS === 'android' &&
          isAppLockSupported() &&
          !(await keychain.isPasscodeAuthAvailable().catch(() => true))
        ) {
          await keychain.resetGenericPassword({ service: SERVICE });
          return true;
        }
        return false;
      }
    },

    /** Turning the lock off needs the same authentication as unlocking. */
    async disable(): Promise<boolean> {
      if (!(await this.unlock('Turn off app lock'))) {
        return false;
      }
      await keychain.resetGenericPassword({ service: SERVICE });
      return true;
    },
  };
}

export type AppLock = ReturnType<typeof createAppLock>;

export const appLock = createAppLock();
