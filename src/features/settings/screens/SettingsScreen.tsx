import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { getAppDatabase } from '../../../data/db/appDatabase';
import { createDataRepository } from '../../../data/repositories/dataRepository';
import { appLock } from '../../../data/security/appLock';
import type { MainTabScreenProps } from '../../../navigation/types';
import {
  Button,
  Card,
  ListRow,
  Screen,
  SectionHeader,
  Text,
  categoryLabel,
  useAppTheme,
} from '../../../ui';
import {
  clearCaptureQueue,
  openAccessSettings,
} from '../../capture/api/notificationCapture';
import {
  captureRepository,
  notifyCapturesChanged,
  onCapturesChanged,
} from '../../capture/captureService';
import { useCaptureAccess } from '../../capture/hooks/useCaptureAccess';

const dataRepository = createDataRepository(getAppDatabase);

interface SettingsViewProps {
  capture: { supported: boolean; granted: boolean; pending: number };
  onSetUpCapture: () => void;
  onReviewCaptures: () => void;
  onOpenAccessSettings: () => void;
  onExport: () => void;
  onDeleteAll: () => void;
  lockEnabled: boolean;
  onToggleLock: () => void;
}

export function SettingsView({
  capture,
  onSetUpCapture,
  onReviewCaptures,
  onOpenAccessSettings,
  onExport,
  onDeleteAll,
  lockEnabled,
  onToggleLock,
}: SettingsViewProps) {
  const { spacing } = useAppTheme();
  return (
    <Screen testID="settings">
      <SectionHeader title="App lock" />
      <Card style={{ gap: spacing.md }}>
        <Text tone="textMuted" testID={lockEnabled ? 'lock-on' : 'lock-off'}>
          {lockEnabled
            ? 'On. Arth asks for Face ID, your fingerprint or your phone PIN when you open it, and after 30 seconds away.'
            : 'Off. Ask for Face ID, your fingerprint or your phone PIN whenever Arth opens.'}
        </Text>
        <Button
          label={lockEnabled ? 'Turn off app lock' : 'Turn on app lock'}
          variant={lockEnabled ? 'secondary' : 'primary'}
          onPress={onToggleLock}
          testID="toggle-lock"
        />
      </Card>

      <SectionHeader title="Automatic capture" />
      <Card style={{ gap: spacing.md }}>
        {!capture.supported ? (
          <Text tone="textMuted" testID="capture-unsupported">
            Automatic capture uses Android's notification access, which iPhone
            doesn't offer. Use + Add on Home to log a spend in a few taps.
          </Text>
        ) : capture.granted ? (
          <View style={{ gap: spacing.md }} testID="capture-on">
            <Text>
              On. Payments from Google Pay, PhonePe, Paytm and BHIM are
              suggested for you to confirm.
            </Text>
            <ListRow
              title="Review captured payments"
              subtitle={
                capture.pending === 0
                  ? 'Nothing waiting'
                  : `${capture.pending} waiting`
              }
              onPress={onReviewCaptures}
              accessibilityLabel={`Review captured payments, ${capture.pending} waiting`}
              trailing={<Text tone="accent">›</Text>}
            />
            <Button
              label="Turn off in Android settings"
              variant="secondary"
              onPress={onOpenAccessSettings}
              testID="capture-turn-off"
            />
          </View>
        ) : (
          <View style={{ gap: spacing.md }} testID="capture-off">
            <Text>
              Off. Arth can suggest spends from your UPI payment notifications,
              on this phone only.
            </Text>
            <Button
              label="Set up automatic capture"
              onPress={onSetUpCapture}
              testID="capture-set-up"
            />
          </View>
        )}
      </Card>

      <SectionHeader title="Your data" />
      <Card style={{ gap: spacing.md }}>
        <Text tone="textMuted">
          Take a copy of your transactions, or remove everything from this
          phone.
        </Text>
        <Button
          label="Export transactions (CSV)"
          variant="secondary"
          onPress={onExport}
          testID="export-data"
        />
        <Button
          label="Delete all data"
          variant="danger"
          onPress={onDeleteAll}
          testID="delete-all-data"
        />
      </Card>

      <SectionHeader title="Privacy" />
      <Card>
        <Text tone="textMuted">
          Everything you enter stays on this phone, in an encrypted database.
          Arth has no account, server or analytics, and your data is excluded
          from backups and phone-to-phone transfer.
        </Text>
      </Card>
    </Screen>
  );
}

function confirmExport() {
  Alert.alert(
    'Export transactions?',
    "The copy you share or save isn't encrypted or protected by Arth. Only send it somewhere you trust.",
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Export',
        onPress: async () => {
          try {
            const csv = await dataRepository.exportTransactionsCsv(
              categoryLabel,
            );
            await Share.share({ title: 'Arth transactions', message: csv });
          } catch {
            // Not logged: the error could include transaction data.
            Alert.alert("Couldn't export", 'Please try again.');
          }
        },
      },
    ],
  );
}

/** Two confirmations: deleting everything can't be undone. */
function confirmDeleteAll(onDeleted: () => void) {
  Alert.alert(
    'Delete all data?',
    'Every account, spend, budget, bill and captured payment will be removed from this phone.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Continue',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Are you sure?', "This can't be undone.", [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete everything',
              style: 'destructive',
              onPress: async () => {
                try {
                  await dataRepository.deleteAllData();
                  // Queued notifications would otherwise reappear as captures.
                  await clearCaptureQueue().catch(() => undefined);
                  notifyCapturesChanged();
                  onDeleted();
                } catch {
                  Alert.alert("Couldn't delete", 'Please try again.');
                }
              },
            },
          ]),
      },
    ],
  );
}

export function SettingsScreen({ navigation }: MainTabScreenProps<'Settings'>) {
  const { supported, granted } = useCaptureAccess();
  const [pending, setPending] = useState(0);
  const [lockEnabled, setLockEnabled] = useState(false);
  useFocusEffect(
    useCallback(() => {
      appLock
        .isEnabled()
        .then(setLockEnabled)
        .catch(() => setLockEnabled(false));
    }, []),
  );

  async function toggleLock() {
    if (lockEnabled) {
      if (await appLock.disable()) {
        setLockEnabled(false);
      }
      return;
    }
    const result = await appLock.enable();
    if (result === 'enabled') {
      setLockEnabled(true);
    } else if (result === 'unsupported_android') {
      Alert.alert(
        'Needs Android 11 or later',
        "App lock uses your phone's screen lock, which Arth can only check on Android 11 and later.",
      );
    } else if (result === 'no_screen_lock') {
      Alert.alert(
        'Set a screen lock first',
        "App lock uses your phone's own Face ID, fingerprint or PIN. Set one up in your phone's settings, then try again.",
      );
    }
  }
  const refresh = useCallback(() => {
    captureRepository
      .countPending()
      .then(setPending)
      .catch(() => setPending(0));
  }, []);
  useFocusEffect(refresh);
  useEffect(() => onCapturesChanged(refresh), [refresh]);

  return (
    <SettingsView
      capture={{ supported, granted, pending }}
      onSetUpCapture={() => navigation.navigate('CaptureSetup')}
      onReviewCaptures={() => navigation.navigate('ReviewCaptures')}
      onOpenAccessSettings={() => openAccessSettings()}
      onExport={confirmExport}
      onDeleteAll={() => confirmDeleteAll(() => navigation.navigate('Home'))}
      lockEnabled={lockEnabled}
      onToggleLock={toggleLock}
    />
  );
}
