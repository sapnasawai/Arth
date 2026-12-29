import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Keyboard, StyleSheet, View } from 'react-native';
import type { AppLock } from '../../data/security/appLock';
import { Button, Text, useAppTheme } from '../../ui';

/** Coming back within this long doesn't ask again (e.g. a quick app switch). */
export const RELOCK_AFTER_MS = 30_000;

type Status = 'checking' | 'locked' | 'unlocked';

interface AppLockGateProps {
  lock: Pick<AppLock, 'isEnabled' | 'unlock'>;
  children: ReactNode;
  /**
   * Called when the app locks. It must close anything drawn above this view:
   * on iOS, native modal screens are presented over the whole React tree, so
   * the lock screen would otherwise sit underneath them.
   */
  onLock?: () => void;
  clock?: () => number;
}

/**
 * Keeps the app behind the system unlock prompt when app lock is on, and
 * covers the screen whenever the app isn't active so balances don't show in
 * the app switcher. Children stay mounted while relocked, so nothing is lost.
 *
 * It fails closed: if the lock state can't be read, the app locks, and the
 * unlock prompt lets the user straight in when no lock item exists.
 */
export function AppLockGate({
  lock,
  children,
  onLock,
  clock = Date.now,
}: AppLockGateProps) {
  const { colors, spacing } = useAppTheme();
  const [status, setStatus] = useState<Status>('checking');
  const [covered, setCovered] = useState(false);
  const [everUnlocked, setEverUnlocked] = useState(false);
  const leftAt = useRef<number | null>(null);
  // Last known state: null = unknown (treated as enabled, failing closed).
  const enabled = useRef<boolean | null>(null);
  const prompting = useRef(false);

  const readEnabled = useCallback(
    () =>
      lock.isEnabled().then(
        value => (enabled.current = value),
        () => (enabled.current = null),
      ),
    [lock],
  );

  const tryUnlock = useCallback(async () => {
    if (prompting.current) {
      return;
    }
    prompting.current = true;
    try {
      if (await lock.unlock()) {
        setStatus('unlocked');
        setEverUnlocked(true);
      }
    } catch {
      // Stay locked; the Unlock button can try again.
    } finally {
      prompting.current = false;
    }
  }, [lock]);

  const lockNow = useCallback(() => {
    setStatus('locked');
    Keyboard.dismiss(); // so typing can't go into a hidden screen
    onLock?.();
  }, [onLock]);

  useEffect(() => {
    let cancelled = false;
    readEnabled().then(value => {
      if (cancelled) {
        return;
      }
      if (value === false) {
        setStatus('unlocked');
        setEverUnlocked(true);
      } else {
        // Enabled, or unknown because the read failed: lock and prompt.
        setStatus('locked');
        tryUnlock();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [readEnabled, tryUnlock]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        setCovered(true);
        // The system prompt itself briefly makes the app inactive; only a
        // real trip to the background starts the timer.
        if (state === 'background' && leftAt.current === null) {
          leftAt.current = clock();
          readEnabled(); // picks up a lock turned on in Settings meanwhile
        }
        return;
      }
      const returning = leftAt.current !== null;
      const away = returning ? clock() - (leftAt.current as number) : 0;
      leftAt.current = null;
      // A negative gap means the clock was set back: treat it as too long.
      const tooLong = returning && (away < 0 || away > RELOCK_AFTER_MS);
      if (tooLong && enabled.current !== false) {
        // Decide synchronously, before uncovering, so nothing flashes.
        lockNow();
        setCovered(false);
        readEnabled().then(value => {
          if (value === false) {
            setStatus('unlocked');
          } else {
            tryUnlock();
          }
        });
        return;
      }
      setCovered(false);
    });
    return () => subscription.remove();
  }, [clock, lockNow, readEnabled, tryUnlock]);

  const locked = status !== 'unlocked';
  return (
    <View style={styles.flex}>
      {/* Never render the app before the first unlock; afterwards keep it
          mounted (hidden from screen readers) so state survives a relock. */}
      {everUnlocked ? (
        <View
          style={styles.flex}
          importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}
          accessibilityElementsHidden={locked}
        >
          {children}
        </View>
      ) : null}
      {locked || covered ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.cover,
            {
              backgroundColor: colors.background,
              gap: spacing.lg,
              padding: spacing.xl,
            },
          ]}
          testID={locked ? 'lock-screen' : 'privacy-cover'}
        >
          <Text variant="title" accessibilityRole="header">
            Arth
          </Text>
          {status === 'locked' ? (
            <>
              <Text tone="textMuted">Arth is locked</Text>
              <View style={styles.button}>
                <Button label="Unlock" onPress={tryUnlock} testID="unlock" />
              </View>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cover: { alignItems: 'center', justifyContent: 'center' },
  button: { alignSelf: 'stretch' },
});
