/**
 * @format
 */

import { useEffect } from 'react';
import { Appearance, StatusBar, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getAppDatabase } from './src/data/db/appDatabase';
import { createPreferencesRepository } from './src/data/repositories/preferencesRepository';
import { useCaptureDrain } from './src/features/capture/hooks/useCaptureDrain';
import { appLock } from './src/data/security/appLock';
import { AppLockGate } from './src/features/lock/AppLockGate';
import {
  PreferencesProvider,
  usePreferences,
} from './src/features/settings/hooks/usePreferences';
import {
  RootNavigator,
  closeScreensAboveTabs,
} from './src/navigation/RootNavigator';
import { ThemeProvider, useAppTheme } from './src/ui';

const preferencesRepository = createPreferencesRepository(getAppDatabase);

function App() {
  useCaptureDrain();

  return (
    // Gestures only work inside this root view, so it wraps the whole app.
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <PreferencesProvider repository={preferencesRepository}>
          <ThemedApp />
        </PreferencesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Applies the Appearance preference (Settings) to the whole app. */
function ThemedApp() {
  const { preferences } = usePreferences();
  const { theme } = preferences;

  // Also tells the OS, so native UI (alerts, keyboard, pickers) matches.
  useEffect(() => {
    Appearance.setColorScheme(theme === 'system' ? 'unspecified' : theme);
  }, [theme]);

  return (
    <ThemeProvider scheme={theme === 'system' ? undefined : theme}>
      <ThemedStatusBar />
      {/* Mounted straight away, not after preferences load: if the database
          were slow or stuck, the lock and the app must not wait on it. Until
          then the theme follows the phone and amounts stay hidden. */}
      <AppLockGate lock={appLock} onLock={closeScreensAboveTabs}>
        <RootNavigator />
      </AppLockGate>
    </ThemeProvider>
  );
}

function ThemedStatusBar() {
  const { dark } = useAppTheme();
  return <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

export default App;
