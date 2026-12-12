/* eslint-env jest */
// Native modules don't exist in Jest. Libraries ship mocks for this; register them here.

// Gives components fixed safe-area insets instead of reading them from the device.
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

// Replaces gesture-handler's native module with JS stubs.
require('react-native-gesture-handler/jestSetup');

// Runs Reanimated animations with Jest timers instead of the UI thread.
require('react-native-reanimated').setUpTests();
