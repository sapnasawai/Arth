import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, Share } from 'react-native';
import { getAppDatabase } from '../../../data/db/appDatabase';
import { createDataRepository } from '../../../data/repositories/dataRepository';
import type { ThemePreference } from '../../../data/repositories/preferencesRepository';
import { appLock } from '../../../data/security/appLock';
import type { MainTabScreenProps } from '../../../navigation/types';
import {
  ListRow,
  ListSection,
  ListSectionItem,
  Screen,
  SegmentedControl,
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
    <Screen
      testID="settings"
      // A tab root: the tab bar already sits over the bottom inset.
      bottomInset={false}
      contentContainerStyle={{ gap: spacing.xl }}
    >
      <ListSection
        title="Security"
        footer={
          lockEnabled
            ? `Arth asks for your ${UNLOCK_METHODS} when you open it, and after 30 seconds away.`
            : `Turn on to ask for your ${UNLOCK_METHODS} whenever Arth opens.`
        }
        footerTestID={lockEnabled ? 'lock-on' : 'lock-off'}
      >
        <ListRow
          icon="lock"
          title="App lock"
          subtitle={UNLOCK_SUBTITLE}
          wrap
          // The switch shows the saved state; the enable/disable flow (with
          // its own prompts and alerts) decides whether it actually changes.
          toggle={{ value: lockEnabled, onValueChange: () => onToggleLock() }}
          testID="toggle-lock"
        />
      </ListSection>

      <ListSection
        title="Appearance"
        footer="System follows your phone's light or dark setting."
      >
        <ListSectionItem style={{ gap: spacing.sm }}>
          <Text>Theme</Text>
          <SegmentedControl
            options={THEME_OPTIONS}
            value={theme}
            onChange={onChangeTheme}
            accessibilityLabel="Theme"
            testID="theme"
          />
        </ListSectionItem>
      </ListSection>

      {!capture.supported ? (
        <ListSection
          title="Automatic capture"
          footer="Automatic capture uses Android's notification access, which iPhone doesn't offer. Use + Add on Home to log a spend in a few taps."
          footerTestID="capture-unsupported"
        >
          <ListRow
            icon="bell"
            iconTone="neutral"
            title="Automatic capture"
            value="Android only"
            wrap
          />
        </ListSection>
      ) : capture.granted ? (
        <ListSection
          title="Automatic capture"
          footer="On. Payments from Google Pay, PhonePe, Paytm and BHIM are suggested for you to confirm."
          testID="capture-on"
        >
          <ListRow
            icon="bell"
            title="Review captured payments"
            subtitle={
              capture.pending === 0
                ? 'Nothing waiting'
                : `${capture.pending} waiting`
            }
            wrap
            chevron
            onPress={onReviewCaptures}
            accessibilityLabel={`Review captured payments, ${capture.pending} waiting`}
          />
          <ListRow
            title="Turn off in Android settings"
            subtitle="Opens notification access"
            wrap
            chevron
            onPress={onOpenAccessSettings}
            testID="capture-turn-off"
          />
        </ListSection>
      ) : (
        <ListSection
          title="Automatic capture"
          footer="Off. Arth can suggest spends from your UPI payment notifications, on this phone only."
          testID="capture-off"
        >
          <ListRow
            icon="bell"
            title="Set up automatic capture"
            subtitle="Suggest spends from UPI payment alerts"
            wrap
            chevron
            onPress={onSetUpCapture}
            testID="capture-set-up"
          />
        </ListSection>
      )}

      <ListSection title="Money">
        <ListRow
          icon="wallet"
          title="Accounts"
          subtitle="Bank, cash, wallet and card balances"
          wrap
          chevron
          onPress={onOpenAccounts}
          accessibilityLabel="Accounts"
          testID="open-accounts"
        />
        <ListRow
          icon="receipt"
          title="Bills"
          subtitle="Rent, subscriptions and other monthly bills"
          wrap
          chevron
          onPress={onOpenBills}
          accessibilityLabel="Bills"
          testID="open-bills"
        />
        <ListRow
          icon="tag"
          title="Category rules"
          subtitle="Merchants Arth files under a category for you"
          wrap
          chevron
          onPress={onOpenCategoryRules}
          accessibilityLabel="Category rules"
          testID="open-category-rules"
        />
      </ListSection>

      <ListSection
        title="Your data"
        footer="Deleting removes every account, spend, budget, bill and captured payment from this phone. It can't be undone."
      >
        <ListRow
          icon="download"
          title="Export transactions (CSV)"
          subtitle="Share or save a copy"
          wrap
          onPress={onExport}
          testID="export-data"
        />
        <ListRow
          icon="trash-2"
          iconTone="negative"
          title="Delete all data"
          destructive
          wrap
          onPress={onDeleteAll}
          testID="delete-all-data"
        />
      </ListSection>

      <ListSection
        title="Privacy"
        footer="Everything you enter stays on this phone, in an encrypted database that only this phone can read. Arth has no account, server or analytics."
      >
        <ListRow
          icon="eye-off"
          title="Hide amounts on Home"
          subtitle="Hidden each time you open or return to Arth. Tap Show amounts to see them."
          wrap
          toggle={{ value: hideAmounts, onValueChange: onChangeHideAmounts }}
          testID="hide-amounts-default"
        />
      </ListSection>

      <ListSection
        title="About"
        footer="Arth is built with open-source software. Each library's licence is included with its source code."
      >
        <ListRow
          icon="info"
          iconTone="neutral"
          title={APP_NAME}
          value={`Version ${APP_VERSION} (${APP_BUILD})`}
          accessibilityLabel={`${APP_NAME}, version ${APP_VERSION}, build ${APP_BUILD}`}
          testID="about-version"
        />
      </ListSection>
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

// Android has no Face ID; its biometric prompt covers fingerprint, face
// unlock and the screen lock, so name those instead.
const UNLOCK_SUBTITLE = Platform.select({
  ios: 'Face ID, Touch ID or passcode',
  default: 'Fingerprint, face unlock or screen lock',
});
const UNLOCK_METHODS = Platform.select({
  ios: 'Face ID, Touch ID or passcode',
  default: 'fingerprint, face unlock or screen lock',
});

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
      try {
        if (await appLock.disable()) {
          setLockEnabled(false);
        }
      } catch {
        alertNotSaved();
      }
      return;
    }
    let result: Awaited<ReturnType<typeof appLock.enable>>;
    try {
      result = await appLock.enable();
    } catch {
      alertNotSaved();
      return;
    }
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
        `App lock uses your phone's own ${UNLOCK_METHODS}. Set one up in your phone's settings, then try again.`,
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
