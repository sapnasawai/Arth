# 0004. Encrypted on-device storage with op-sqlite (SQLCipher)

- **Status:** Accepted
- **Date:** 2026-12-12
- **Deciders:** Sapna Sawai (owner), with Claude as reviewer

## Context

Arth's core job is recording every spend, down to ₹10, and answering questions about it: today's total, spend per category, search, monthly trends. Until now the dashboard used mock data that reset on every launch. The data is Restricted under `SECURITY_BASELINE.md`, so it must be encrypted at rest. There is no backend yet (Phase 4+), so storage is on the device.

## Decision

- **Database:** `@op-engineering/op-sqlite` 19.0.7 with **SQLCipher** turned on (`"op-sqlite": { "sqlcipher": true }` in `package.json`). The whole database file is encrypted.
- **Key:** a random 256-bit key created on first launch with `crypto.getRandomValues`. This comes from `react-native-get-random-values` 2.1.0, which wraps the OS's secure random source. The key is stored with `react-native-keychain` 11.0.0 in the iOS Keychain / Android Keystore as `WHEN_UNLOCKED_THIS_DEVICE_ONLY`. That means it's readable only while the device is unlocked, and it's never included in backups or device transfers.
- **Schema:** versioned SQL migrations (`src/data/db/migrations.ts`) tracked by SQLite's `user_version`. Constraints repeat the domain rules: integer paise greater than 0, valid kinds, and income vs expense fields.
- **Access:** screens keep depending on repository interfaces. `src/data` implements them. Rows are validated when read (`rows.ts`), because the database is still external data.
- **Testing:** the same SQL runs in Jest against Node's built-in `node:sqlite`, so migrations, constraints and queries are tested without a device and without an extra dependency.
- **Development data:** an empty database is filled with synthetic data only when `__DEV__` is true. Release builds start empty.

All three libraries are MIT-licensed and actively maintained (released within the last two months). They are compatible with React Native 0.88 and the New Architecture.

## Alternatives considered

- **react-native-mmkv (encrypted key-value):** very fast and good for settings, but it can't run queries. Years of small spends would have to be loaded into memory and filtered in JavaScript.
- **expo-sqlite:** solid, but it requires adding Expo's module system to this bare React Native app first.
- **WatermelonDB:** designed for sync, but its last release was July 2025 and it has no SQLCipher support.
- **Realm:** deprecated by MongoDB.
- **react-native-quick-crypto for random bytes:** a 6 MB full crypto suite with Expo and Nitro peer requirements. That's overkill for generating one key.
- **SQLite `randomblob()` for the key:** not guaranteed to be cryptographically secure.

## Consequences

- Data now survives restarts and is unreadable without the device-bound key.
- **If the key is lost, the data is lost.** For example, Android clears Keystore entries on uninstall, and the key is excluded from backups by design. Until sync or backup exists, **Export data** in Settings is the user's safety net. Android backups were already disabled (`allowBackup="false"`).
- SQLCipher adds a few MB to the app. Native code changes require `pod install` and a rebuild.
- A new user starts with no accounts and a ₹0 budget. Onboarding or Settings must let them set a budget (next PRs).
- Schema changes must be new migrations. Never edit one that has shipped.
