import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import {
  isAccessGranted,
  isCaptureSupported,
} from '../api/notificationCapture';

export interface CaptureAccess {
  /** Android with the native module present. */
  supported: boolean;
  /** The user has granted notification access in system settings. */
  granted: boolean;
}

/**
 * Notification-access state, re-checked whenever the app returns to the
 * foreground — the user grants or revokes it in system settings, outside Arth.
 */
export function useCaptureAccess(): CaptureAccess {
  const supported = isCaptureSupported();
  const read = useCallback(() => supported && isAccessGranted(), [supported]);
  const [granted, setGranted] = useState(read);

  useEffect(() => {
    if (!supported) {
      return;
    }
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        setGranted(read());
      }
    });
    return () => subscription.remove();
  }, [supported, read]);

  return { supported, granted };
}
