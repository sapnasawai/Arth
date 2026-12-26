import { useEffect } from 'react';
import { AppState } from 'react-native';
import { isCaptureSupported } from '../api/notificationCapture';
import { drainNow } from '../captureService';

/**
 * Drains the native capture queue when the app starts and whenever it returns
 * to the foreground (ADR 0006 §2: parsing happens in TypeScript on app open).
 */
export function useCaptureDrain(): void {
  useEffect(() => {
    if (!isCaptureSupported()) {
      return;
    }
    drainNow();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        drainNow();
      }
    });
    return () => subscription.remove();
  }, []);
}
