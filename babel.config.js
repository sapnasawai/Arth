module.exports = {
  presets: ['module:@react-native/babel-preset'],
  // Compiles functions marked 'worklet' (used by Reanimated) so they can run on
  // the UI thread. Must stay the last plugin.
  plugins: ['react-native-worklets/plugin'],
};
