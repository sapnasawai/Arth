# 0001. Navigation, animation and gesture libraries

- **Status:** Accepted
- **Date:** 2026-12-12
- **Deciders:** Sapna Sawai (owner), with Claude as reviewer
- **Implemented in:** PR #2

## Context

Every Arth screen needs navigation between screens, and most upcoming features (dashboard, transaction lists, budgets) will need smooth animations and gestures such as swipe actions. These libraries include native code, so adding them later — once the app is large — makes build problems harder to isolate. The app was a near-empty React Native 0.88.1 project with the New Architecture enabled.

## Decision

Install these libraries, pinned to exact versions:

| Library | Version | Purpose |
|---|---|---|
| `@react-navigation/native` | 7.5.3 | Navigation container, theming, linking |
| `@react-navigation/native-stack` | 7.21.2 | Stack navigation using native platform screens |
| `@react-navigation/bottom-tabs` | 7.22.1 | Bottom tab bar |
| `react-native-screens` | 4.31.0 | Native screen containers (required by native-stack) |
| `react-native-reanimated` | 4.8.1 | Animations that run on the UI thread |
| `react-native-worklets` | 0.14.1 | Runtime that executes Reanimated's worklets; must match Reanimated |
| `react-native-gesture-handler` | 3.5.1 | Native gesture recognition (v3, hook-based API) |

All are MIT-licensed, maintained by Software Mansion or the React Navigation team, had releases within two weeks of the decision, and see 5–17M downloads a week. Reanimated 4.8 officially supports React Native 0.87–0.89 and requires the New Architecture (enabled). Android verified on an emulator; iOS not yet built.

## Alternatives considered

- **Expo Router** — file-based routing built on React Navigation; requires adopting Expo, which proposal D1 in `TECHNICAL_ARCHITECTURE.md` (bare React Native CLI) rejected.
- **React Native's built-in `Animated` API instead of Reanimated** — no dependency, but animations driven from JavaScript stutter whenever the JS thread is busy, which a finance app with large lists will hit.
- **Install only when first needed** — fewer dependencies today, but native setup (Babel plugin, Jest mocks, Android activity changes) is easier to get right and debug on a near-empty app. Chosen exception to the "add when needed" rule for these near-universal libraries only.
- **`react-native-svg` now** — deferred: dashboard v1 uses View-based charts and text-only tabs. Add it when icons or charts are built.

## Consequences

- Every new screen plugs into `src/navigation/` with typed routes; TypeScript rejects navigation to unknown screens.
- Native builds are required after these libraries change (hot reload is not enough), and iOS needs `pod install`.
- `babel.config.js` must keep the worklets plugin last; `jest.config.js` and `jest.setup.js` carry the transforms and mocks these libraries need.
- Reanimated and Worklets must be upgraded together; Gesture Handler v3 is a new major version, so check migration notes on upgrade.
- 4 of the 7 libraries add native code — part of the app's supply-chain surface, kept current through Dependabot.
