import { getAppDatabase } from '../../data/db/appDatabase';
import { createCaptureRepository } from '../../data/repositories/captureRepository';
import { createTransactionRepository } from '../../data/repositories/transactionRepository';
import { drainCaptureQueue } from './api/notificationCapture';

/** The app's capture repository. Synthetic `adb` notifications count only in development builds. */
export const captureRepository = createCaptureRepository(
  getAppDatabase,
  undefined,
  { allowTestSource: __DEV__ },
);

/** Used by the review screen for quick-add defaults (accounts, last category). */
export const captureTransactions = createTransactionRepository(getAppDatabase);

type Listener = () => void;
const listeners = new Set<Listener>();

/** Called whenever pending captures may have changed (new arrivals, confirm, dismiss). */
export function onCapturesChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyCapturesChanged(): void {
  listeners.forEach(listener => listener());
}

let draining: Promise<void> | null = null;

/**
 * Moves the native queue into the database. Concurrent calls share one run.
 * Failures leave items queued for the next attempt and are not logged:
 * errors here could carry notification-derived data (ADR 0006 req. 7).
 */
export function drainNow(): Promise<void> {
  if (!draining) {
    draining = drainCaptureQueue(captureRepository)
      .then(added => {
        if (added > 0) {
          notifyCapturesChanged();
        }
      })
      .catch(() => undefined)
      .finally(() => {
        draining = null;
      });
  }
  return draining;
}
