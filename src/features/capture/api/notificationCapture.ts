import { Platform } from 'react-native';
import type { RawNotification } from '../../../core/paymentNotification';
import type { CaptureRepository } from '../../../data/repositories/captureRepository';
import NativeNotificationCapture, {
  type Spec,
} from '../../../native/NativeNotificationCapture';

type NativeCapture = Pick<Spec, 'readQueue' | 'acknowledge'>;

/** Notification capture exists only on Android (ADR 0006); iOS has no equivalent. */
export function isCaptureSupported(
  native: Spec | null | undefined = NativeNotificationCapture,
): boolean {
  return Platform.OS === 'android' && native != null;
}

export function isAccessGranted(
  native: Spec | null | undefined = NativeNotificationCapture,
): boolean {
  return native?.isAccessGranted() ?? false;
}

export function openAccessSettings(
  native: Spec | null | undefined = NativeNotificationCapture,
): void {
  native?.openAccessSettings();
}

/**
 * Moves queued notifications into the database as pending captures.
 *
 * Items are removed from the native queue only after ingest has committed, so
 * a database failure loses nothing. Items that are malformed or not spends are
 * acknowledged too: they will never parse, and keeping them would grow the
 * queue forever. The parser validates every field (it crossed the bridge).
 */
export async function drainCaptureQueue(
  captures: Pick<CaptureRepository, 'ingest'>,
  native: NativeCapture | null | undefined = NativeNotificationCapture,
): Promise<number> {
  if (!native) {
    return 0;
  }
  const queued: unknown = await native.readQueue();
  if (!Array.isArray(queued) || queued.length === 0) {
    return 0;
  }
  const ids = queued
    .map(item => (item as { id?: unknown } | null)?.id)
    .filter((id): id is string => typeof id === 'string');
  const added = await captures.ingest(queued as RawNotification[]);
  await native.acknowledge(ids);
  return added;
}

/** Empties the native queue without ingesting it, e.g. when deleting all data. */
export async function clearCaptureQueue(
  native: NativeCapture | null | undefined = NativeNotificationCapture,
): Promise<void> {
  if (!native) {
    return;
  }
  const queued: unknown = await native.readQueue();
  if (Array.isArray(queued) && queued.length > 0) {
    await native.acknowledge(
      queued
        .map(item => (item as { id?: unknown } | null)?.id)
        .filter((id): id is string => typeof id === 'string'),
    );
  }
}
