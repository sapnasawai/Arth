import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';

/**
 * A number that goes up each time the screen regains focus (not on first
 * focus), e.g. on returning from "Manage category rules", so the screen can
 * re-read data that may have changed meanwhile.
 */
export function useRefocusKey(): number {
  const [key, setKey] = useState(0);
  const focusedBefore = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) {
        setKey(k => k + 1);
      }
      focusedBefore.current = true;
    }, []),
  );
  return key;
}
