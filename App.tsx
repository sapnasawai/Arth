/**
 * @format
 */

import { StatusBar, StyleSheet, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useCaptureDrain } from './src/features/capture/hooks/useCaptureDrain';
import { RootNavigator } from './src/navigation/RootNavigator';
import { ThemeProvider } from './src/ui';

function App() {
  const isDarkMode = useColorScheme() === 'dark';
  useCaptureDrain();

  return (
    // Gestures only work inside this root view, so it wraps the whole app.
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider>
          <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
          <RootNavigator />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

export default App;
