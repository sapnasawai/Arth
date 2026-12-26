import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/** One notification from the native encrypted queue (ADR 0006). */
export type QueuedNotification = {
  id: string;
  packageName: string;
  title: string;
  text: string;
  postedAt: string;
};

/**
 * Android-only bridge to the notification listener. Implemented in
 * android/app/src/main/java/com/arth/capture/. There is no iOS module, so
 * `get` (not `getEnforcing`) returns null there.
 */
export interface Spec extends TurboModule {
  /** Whether the user has granted Arth notification access in system settings. */
  isAccessGranted(): boolean;
  /** Opens the system screen where the user grants or revokes access. */
  openAccessSettings(): void;
  /** Decrypts and returns queued notifications, oldest first. Doesn't remove them. */
  readQueue(): Promise<Array<QueuedNotification>>;
  /** Deletes the given items; call only after they've been ingested. */
  acknowledge(ids: ReadonlyArray<string>): Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('NotificationCapture');
