import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { getAppDatabase } from '../../../data/db/appDatabase';
import { createDataRepository } from '../../../data/repositories/dataRepository';
import type { ThemePreference } from '../../../data/repositories/preferencesRepository';
import { appLock } from '../../../data/security/appLock';
import type { MainTabScreenProps } from '../../../navigation/types';
import {
  Button,
  Card,
  ListRow,
  Screen,
  SectionHeader,
  SegmentedControl,
  SwitchRow,
  Text,
  type SegmentOption,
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
import { useOnboarding } from '../../onboarding/OnboardingProvider';
import { APP_BUILD, APP_NAME, APP_VERSION } from '../appInfo';
import { usePreferences } from '../hooks/usePreferences';

const dataRepository = createDataRepository(getAppDatabase);

const THEME_OPTIONS: readonly SegmentOption<ThemePreference>[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const chevron = <Text tone="accent">›</Text>;

interface SettingsViewProps {
  capture: { supported: boolean; granted: boolean; pending: number };
  onSetUpCapture: () => void;
  onReviewCaptures: () => void;
  onOpenAccessSettings: () => void;
  onExport: () => void;
  onDeleteAll: () => void;
  lockEnabled: boolean;
  onToggleLock: () => void;
  theme: ThemePreference;
  onChangeTheme: (theme: ThemePreference) => void;
  hideAmounts: boolean;
  onChangeHideAmounts: (hide: boolean) => void;
  onOpenAccounts: () => void;
  onOpenBills: () => void;
  onOpenCategoryRules: () => void;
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
  theme,
  onChangeTheme,
  hideAmounts,
  onChangeHideAmounts,
  onOpenAccounts,
  onOpenBills,
  onOpenCategoryRules,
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

      <SectionHeader title="Appearance" />
      <Card style={{ gap: spacing.md }}>
        <Text tone="textMuted">
          System follows your phone's light or dark setting.
        </Text>
        <SegmentedControl
          options={THEME_OPTIONS}
          value={theme}
          onChange={onChangeTheme}
          accessibilityLabel="Theme"
          testID="theme"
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
              trailing={chevron}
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

      <SectionHeader title="Money" />
      <Card>
        <ListRow
          title="Accounts"
          subtitle="Bank, cash, wallet and card balances"
          onPress={onOpenAccounts}
          accessibilityLabel="Accounts"
          trailing={chevron}
          testID="open-accounts"
        />
        <ListRow
          title="Bills"
          subtitle="Rent, subscriptions and other monthly bills"
          onPress={onOpenBills}
          accessibilityLabel="Bills"
          trailing={chevron}
          testID="open-bills"
        />
        <ListRow
          title="Category rules"
          subtitle="Merchants Arth files under a category for you"
          onPress={onOpenCategoryRules}
          accessibilityLabel="Category rules"
          trailing={chevron}
          testID="open-category-rules"
        />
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
      <Card style={{ gap: spacing.md }}>
        <SwitchRow
          label="Hide amounts on Home"
          description="Home hides amounts each time you open or return to Arth. Tap Show amounts to see them."
          value={hideAmounts}
          onValueChange={onChangeHideAmounts}
          testID="hide-amounts-default"
        />
        <Text tone="textMuted">
          Everything you enter stays on this phone, in an encrypted database.
          Arth has no account, server or analytics, and your data is excluded
          from backups and phone-to-phone transfer.
        </Text>
      </Card>

      <SectionHeader title="About" />
      <Card style={{ gap: spacing.sm }}>
        <ListRow
          title={APP_NAME}
          subtitle={`Version ${APP_VERSION} (${APP_BUILD})`}
          accessibilityLabel={`${APP_NAME}, version ${APP_VERSION}, build ${APP_BUILD}`}
          testID="about-version"
        />
        <Text variant="caption" tone="textMuted">
          Arth is built with open-source software. Each library's licence is
          included with its source code.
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

function alertNotSaved() {
  Alert.alert("Couldn't save that setting", 'Please try again.');
}

export function SettingsScreen({ navigation }: MainTabScreenProps<'Settings'>) {
  const { supported, granted } = useCaptureAccess();
  const [pending, setPending] = useState(0);
  const [lockEnabled, setLockEnabled] = useState(false);
  const { preferences, setTheme, setHideAmounts, reload } = usePreferences();
  const { recheck: recheckFirstRun } = useOnboarding();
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
      onDeleteAll={() =>
        confirmDeleteAll(() => {
          // Preferences were deleted too: go back to the defaults on screen.
          reload();
          navigation.navigate('Home');
          // No accounts left: the app goes back to first-run onboarding.
          recheckFirstRun();
        })
      }
      lockEnabled={lockEnabled}
      onToggleLock={toggleLock}
      theme={preferences.theme}
      onChangeTheme={theme => setTheme(theme).catch(alertNotSaved)}
      hideAmounts={preferences.hideAmounts}
      onChangeHideAmounts={hide => setHideAmounts(hide).catch(alertNotSaved)}
      onOpenAccounts={() => navigation.navigate('Accounts')}
      onOpenBills={() => navigation.navigate('Bills')}
      onOpenCategoryRules={() => navigation.navigate('CategoryRules')}
    />
  );
}
