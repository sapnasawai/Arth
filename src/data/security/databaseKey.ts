import * as Keychain from 'react-native-keychain';

// React Native's types don't declare Web Crypto; this is the one function we use.
declare const crypto: {
  getRandomValues<T extends ArrayBufferView>(array: T): T;
};

const SERVICE = 'in.arthapp.app.database-key';
const KEY_BYTES = 32; // 256-bit key for SQLCipher

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Returns the database encryption key, creating it on first launch.
 *
 * The key never leaves the device's secure storage (iOS Keychain / Android
 * Keystore), is readable only while the device is unlocked, and is excluded
 * from backups and device transfers ("this device only"). If it is lost, the
 * encrypted database can't be read — export/backup must cover that later.
 */
export async function getOrCreateDatabaseKey(): Promise<string> {
  const existing = await Keychain.getGenericPassword({ service: SERVICE });
  if (existing) {
    return existing.password;
  }

  // crypto.getRandomValues is provided by react-native-get-random-values
  // (imported in index.js), backed by the OS's secure random source.
  const key = toHex(crypto.getRandomValues(new Uint8Array(KEY_BYTES)));
  const saved = await Keychain.setGenericPassword('arth', key, {
    service: SERVICE,
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  if (!saved) {
    throw new Error('Could not store the database key');
  }
  return key;
}
