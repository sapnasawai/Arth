import { useEffect } from 'react';
import { AppState } from 'react-native';
import { getAppDatabase } from '../../../data/db/appDatabase';
import { createCaptureRepository } from '../../../data/repositories/captureRepository';
import {
  drainCaptureQueue,
  isCaptureSupported,
} from '../api/notificationCapture';

const captures = createCaptureRepository(getAppDatabase, undefined, {
  // Synthetic `adb` notifications are accepted in development builds only.
  allowTestSource: __DEV__,
});

/**
 * Drains the native capture queue when the app starts and whenever it returns
 * to the foreground (ADR 0006 §2: parsing happens in TypeScript on app open).
 */
export function useCaptureDrain(): void {
  useEffect(() => {
    if (!isCaptureSupported()) {
      return;
    }
    let running = false;
    const drain = () => {
      if (running) {
        return;
      }
      running = true;
      // Failures leave items queued for the next attempt. Nothing is logged:
      // errors here could carry notification-derived data (ADR 0006 req. 7).
      drainCaptureQueue(captures)
        .catch(() => undefined)
        .finally(() => {
          running = false;
        });
    };
    drain();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        drain();
      }
    });
    return () => subscription.remove();
  }, []);
}
