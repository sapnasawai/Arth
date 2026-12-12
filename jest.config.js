module.exports = {
  preset: '@react-native/jest-preset',
  // Libraries published as untranspiled ESM must go through Babel. The preset
  // only covers react-native and @react-native/*; this adds react-native-*
  // libraries (e.g. reanimated) and @react-navigation/*.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native(-[a-z-]+)?|@react-native(-community)?|@react-navigation)/)',
  ],
  // Reanimated's resolver (which wraps the worklets one) picks the JS
  // implementations that can run without native code.
  resolver: 'react-native-reanimated/jest/resolver',
  setupFiles: ['<rootDir>/jest.setup.js'],
};
