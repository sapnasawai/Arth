import * as Keychain from 'react-native-keychain';
import { randomBytes, toHex } from './random';

const SERVICE = 'in.arthapp.app.database-key';
const KEY_BYTES = 32; // 256-bit key for SQLCipher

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

  const key = toHex(randomBytes(KEY_BYTES));
  const saved = await Keychain.setGenericPassword('arth', key, {
    service: SERVICE,
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  if (!saved) {
    throw new Error('Could not store the database key');
  }
  return key;
}
