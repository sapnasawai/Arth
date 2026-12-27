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

// Storage: the polyfill is unnecessary (Node has crypto.getRandomValues), the
// keychain becomes an in-memory map, and op-sqlite runs our real SQL against
// Node's built-in SQLite.
jest.mock('react-native-get-random-values', () => ({}));
jest.mock('react-native-keychain', () => {
  const store = new Map();
  return {
    ACCESSIBLE: {
      WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WhenUnlockedThisDeviceOnly',
      WHEN_PASSCODE_SET_THIS_DEVICE_ONLY: 'WhenPasscodeSetThisDeviceOnly',
    },
    ACCESS_CONTROL: {
      BIOMETRY_ANY_OR_DEVICE_PASSCODE: 'BiometryAnyOrDevicePasscode',
    },
    hasGenericPassword: jest.fn(async ({ service }) => store.has(service)),
    isPasscodeAuthAvailable: jest.fn(async () => true),
    resetGenericPassword: jest.fn(async ({ service }) => store.delete(service)),
    getGenericPassword: jest.fn(
      async ({ service }) => store.get(service) ?? false,
    ),
    setGenericPassword: jest.fn(async (username, password, { service }) => {
      store.set(service, { username, password, service });
      return { service, storage: 'test' };
    }),
  };
});
jest.mock('@op-engineering/op-sqlite', () => ({
  open: () =>
    require('./src/data/testing/nodeSqliteDatabase').createNodeSqliteDatabase(),
}));
