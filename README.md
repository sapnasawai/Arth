# Arth

Arth (अर्थ: "wealth, meaning, purpose") is a personal finance app for people in India, in early development. The aim is to help people notice every spend, even ₹10–20, and see how much they can safely spend today.

## Current stage

- **Early development (pre-alpha).** There are no releases, no store listings and no users.
- Runs on the Android emulator and iOS simulator.
- **Working now:** a dashboard; fast manual expense entry; a transactions list grouped by day, with search; editing and deleting spends.
- All data stays on the device. There's no backend, no account sign-in and no bank connection.
- Development uses synthetic data only.

See [`docs/STATUS.md`](docs/STATUS.md) for what's in progress and known issues, and [`docs/PRODUCT_BRIEF.md`](docs/PRODUCT_BRIEF.md) for scope and what's planned.

## Technology

- React Native 0.88 (CLI, New Architecture, Hermes), React 19 and TypeScript (strict).
- React Navigation, Reanimated and Gesture Handler.
- On-device SQLite through op-sqlite with SQLCipher, with the key kept in the iOS Keychain / Android Keystore. See [ADR 0004](docs/adr/0004-encrypted-local-storage.md).
- Jest for tests. GitHub Actions for CI (type-check, lint, format check, tests).
- A backend is planned for later phases (see [`docs/TECHNICAL_ARCHITECTURE.md`](docs/TECHNICAL_ARCHITECTURE.md)).

## Development

Requires Node (version in `.nvmrc`). iOS also needs Xcode, Ruby and CocoaPods.

```sh
npm ci
npm start                 # Metro
npm run android           # or: npm run ios (first: bundle install && (cd ios && bundle exec pod install))
npm run typecheck && npm run lint && npm run format:check && npm test
```

Contribution rules, conventions and safety rules for AI-assisted work are in [`CLAUDE.md`](CLAUDE.md) and [`docs/ENGINEERING_WORKFLOW.md`](docs/ENGINEERING_WORKFLOW.md). Architecture decisions are in [`docs/adr/`](docs/adr/README.md).

Please don't put real financial data (statements, account or card numbers, UPI IDs) in issues, pull requests or test fixtures. The repository is public.
