import { useEffect } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/**
 * Speaks `message` to the screen reader whenever it changes to a new non-empty
 * value. Android already reads `accessibilityLiveRegion` text; iOS has no live
 * regions, so without this VoiceOver users never hear a validation error or
 * a status change that appears away from their focus.
 */
export function useAnnounce(message: string | null | undefined): void {
  useEffect(() => {
    if (message && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, [message]);
}

/** One-off announcement on both platforms (e.g. "Dismissed" after a card leaves). */
export function announce(message: string): void {
  AccessibilityInfo.announceForAccessibility(message);
}
