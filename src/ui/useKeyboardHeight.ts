import { useEffect, useState } from 'react';
import { Dimensions, Keyboard, Platform } from 'react-native';

/**
 * Height of the on-screen keyboard, 0 when hidden. Lets a screen keep a footer
 * (e.g. a Save button) visible above the keyboard.
 *
 * iOS never resizes the window for the keyboard. Android used to, through
 * windowSoftInputMode="adjustResize", but the app draws edge-to-edge
 * (gradle.properties edgeToEdgeEnabled), and from Android 11 (API 30) an
 * edge-to-edge window is no longer resized: the keyboard simply covers the
 * bottom of the screen (seen on the Android 15 emulator, 2026-12-29). Below
 * API 30 adjustResize still applies, so we report 0 there to avoid lifting
 * the footer twice. That older path is unverified on a device.
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const android = Platform.OS === 'android';
    if (android && Number(Platform.Version) < 30) {
      return;
    }
    // iOS has "will" events so the footer moves with the keyboard; Android
    // only reports "did".
    // On Android the reported height leaves out the navigation-bar strip
    // under the keyboard, so measure from the keyboard's top edge instead.
    const show = Keyboard.addListener(
      android ? 'keyboardDidShow' : 'keyboardWillShow',
      e =>
        setHeight(
          android
            ? Math.max(
                0,
                Dimensions.get('screen').height - e.endCoordinates.screenY,
              )
            : e.endCoordinates.height,
        ),
    );
    const hide = Keyboard.addListener(
      android ? 'keyboardDidHide' : 'keyboardWillHide',
      () => setHeight(0),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return height;
}
