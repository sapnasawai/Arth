# Arth — Security Baseline

> Status: **Draft for approval** · Last updated: 2026-11-30
>
> This is an engineering baseline, not legal advice. Before handling real users' data, obtain a review from someone qualified in Indian data-protection and financial regulation.

## 1. Principles

1. **Data minimisation** — collect only what a feature needs. We never need full account numbers, card numbers, CVV, UPI PINs, net-banking passwords or OTPs. If an import contains them, mask or drop them at parse time.
2. **Least privilege** — every person, service and AI agent gets the minimum access needed.
3. **Defence in depth** — no single control is trusted alone (e.g. app checks + API authorisation + database Row-Level Security).
4. **Secure by default** — encryption on, public access off, logging on.
5. **No real data outside production** — development, CI, staging and AI tools use synthetic data only.

## 2. Regulatory context (India) — to verify with an expert

| Area | Relevance to Arth |
|---|---|
| **Digital Personal Data Protection Act 2023 + DPDP Rules 2025** | Core law. Requires notice and explicit consent, purpose limitation, security safeguards, breach notification to the Data Protection Board and users, right to access/correct/erase, grievance officer. Rules are being phased in — track dates. |
| **CERT-In Directions (2022)** | Report certain cyber incidents within **6 hours**; keep ICT logs for **180 days** within India; synchronise clocks to NTP. |
| **RBI** | Arth is not a regulated entity while it only displays user-provided data. Connecting to bank data via the **Account Aggregator** framework requires becoming/partnering with a Financial Information User (FIU) — a regulatory project, not just engineering. Moving money or lending would require licences — out of scope. |
| **Google Play / App Store policies** | Financial-app declarations; Play restricts the SMS permission (relevant if we ever parse bank SMS); privacy labels / Data Safety form must be accurate. |

## 3. Data classification

| Class | Examples | Rules |
|---|---|---|
| **Restricted** | Transactions, balances, statements, budgets, merchant history | Encrypted at rest and in transit; never logged; never sent to analytics; never in AI prompts without consent + minimisation |
| **Confidential** | Email, name, device IDs, auth tokens | Encrypted; tokens only in Keychain/Keystore; masked in logs |
| **Internal** | Feature flags, aggregated anonymous metrics | Normal care |
| **Public** | Marketing copy, open-source code | — |

## 4. Threat model (STRIDE, high level)

Assets: user financial data, user accounts, AWS account, signing keys, source code.

| Threat | Example against Arth | Main controls |
|---|---|---|
| **S**poofing | Stolen password; stolen refresh token from a lost phone | Cognito + MFA/passkeys; short-lived access tokens; refresh-token rotation; app lock with biometrics; remote sign-out of all devices |
| **T**ampering | Modified app or MITM edits API responses | TLS everywhere; server re-validates everything; server computes authoritative numbers; consider Play Integrity / App Attest before launch |
| **R**epudiation | "I never deleted my data" | Append-only audit log of security-relevant actions (sign-in, export, delete) |
| **I**nformation disclosure | IDOR: user A fetches `/transactions/123` belonging to user B; data in logs; screenshots in app switcher; public S3 bucket | Authorisation check on every query + Postgres Row-Level Security; log redaction; hide content when app backgrounds; `FLAG_SECURE` on sensitive screens (Android); S3 Block Public Access; KMS encryption |
| **D**enial of service | Bot floods sign-up or import endpoint; huge CSV upload | WAF rate limits; upload size limits; async import via queue; AWS Budgets alarms |
| **E**levation of privilege | Leaked AWS keys; over-privileged Lambda role; compromised npm package | No long-lived keys (OIDC, IAM roles); per-function IAM; root account locked with hardware MFA; lockfile + audit + Dependabot; CI actions pinned to SHAs |

Each new feature PR includes a short "Security impact" section; larger features get their own mini threat model.

## 5. Controls by layer

### Mobile (target OWASP MASVS)
- Tokens in Keychain/Keystore only (`react-native-keychain`); nothing sensitive in AsyncStorage or plain files.
- Local cache encrypted; key stored in Keychain/Keystore.
- Biometric/PIN app lock with timeout. **Built 2026-12-26** (`src/data/security/appLock.ts`, `AppLockGate`):
  - **How it works:** the "lock on" marker is a keychain item protected by `BIOMETRY_ANY_OR_DEVICE_PASSCODE`, `WHEN_PASSCODE_SET_THIS_DEVICE_ONLY`. Unlocking means reading it, so the system prompt must succeed. The lock asks at launch and after 30 s away. A privacy cover hides the screen whenever the app isn't active, and turning the lock off needs authentication.
  - **It fails closed and can't be skipped:**
    - If the lock state can't be read, the app locks.
    - Relocking is decided before the screen is uncovered, so nothing flashes.
    - A clock set backwards counts as "too long away".
    - Relocking closes any sheet above the tabs (iOS presents modals above the React tree) and dismisses the keyboard.
  - **Android 11+ only:** the library's screen-lock check always fails below API 30. iOS works on any version.
  - **It refuses to turn on without a phone screen lock** (`isPasscodeAuthAvailable`). Without one, Android's keychain silently stored the item *without* authentication; this was found on the emulator and fixed.
  - **If the phone's screen lock is later removed,** the lock turns itself off rather than locking the owner out. Removing a screen lock already needs the phone's PIN.
  - **Known limits:**
    - (1) It's a UI gate. The database key isn't biometry-bound, so background capture keeps working.
    - (2) Android keys allow 5 s after any device authentication, so opening Arth within 5 s of unlocking the phone doesn't ask again.
    - (3) **iOS enforcement is unverified.** The iOS Simulator doesn't run Face ID or passcode checks for keychain access controls (logs show no LocalAuthentication evaluation on read). It must be tested on a real iPhone before release.
    - (4) On iOS the app-switcher snapshot of an open sheet may show content before the JS cover renders. Follow-up: a native iOS overlay window. (Android: closed in release builds by `FLAG_SECURE`, below.)
- Blur/hide sensitive content in the app switcher; block screenshots (Android). **Built 2026-12-27:**
  - **Android — `FLAG_SECURE` on the whole app window, release builds only** (`MainActivity.onCreate`, `if (!BuildConfig.DEBUG)`). The system then blanks the recent-apps thumbnail and blocks screenshots, screen recording and casting to non-secure displays. It covers every screen, because balances appear almost everywhere, and it's native, so it works before any JavaScript draws.
  - **Not covered:** native Alert dialogs and the system share sheet are separate windows without the flag, and accessibility services or a rooted device can still read the screen. Keep financial details out of alert text.
  - **Debug builds are deliberately excluded:** device testing needs screenshots. So a debug build on a phone *does* show content in recents and allows screenshots; never put real data in one (synthetic data only, as always).
  - **iOS has no equivalent flag.** It relies on the JS privacy cover (`AppLockGate`, shown whenever the app isn't active) for the app-switcher snapshot; see known limit (4). iOS can't block screenshots of the app's own screens.
  - Users can't take screenshots of Arth in a release build (e.g. to share a budget). Accepted for now; revisit if users ask, e.g. a per-screen exception for non-sensitive screens.
- No sensitive data in logs, crash reports or analytics events.
- Release builds: Hermes bytecode, ProGuard/R8 enabled, debug menus off, `android:allowBackup` reviewed.
- Root/jailbreak detection: warn, don't block (blocking is easily bypassed and hurts real users) — revisit before launch.
- **Data export (2026-12-26):** export is user-started only (Settings → Your data). It warns that the copy isn't encrypted and goes through the system share sheet (no file is written by Arth). Every CSV cell is escaped against formula injection (`csvCell`), because descriptions can come from other apps' notifications.
- **Delete all data:** two confirmations. It empties every table, then runs `VACUUM` so deleted rows don't linger in free pages, and clears the native capture queue. The Keystore/Keychain database key is kept; the database is empty.
- **Preferences (2026-12-27):** theme and "Hide amounts on Home" are rows in the encrypted database's `settings` table, validated on read (unknown values fall back to the defaults). If they can't be read (or before they have been), amounts stay hidden (fail closed). The app and the lock don't wait for them, so a stuck database can't leave a blank screen. With "Hide amounts on Home" on, Home re-masks whenever the app goes to the background, so amounts aren't showing after a relock. "Delete all data" removes them too, so the app returns to System theme and amounts shown. App lock is *not* a preference row: it stays a keychain item (above).
- **First-run onboarding (2026-12-27):** app lock deliberately **survives "Delete all data"** (it's a keychain item, not a database row), so a phone handed over or reset in-app stays locked. The onboarding Welcome copy is therefore neutral ("App lock in Settings uses your phone's own screen lock") rather than telling the user to turn it on. Onboarding's first-run flag (`onboarding_done`) is a `settings` row and is deleted with everything else.
- **Follow-up — iOS backups:** the encrypted database file is not yet excluded from iCloud/Finder backups, so a copy can leave the phone. It is unreadable there (the key is a this-device-only Keychain item), but user-facing copy must say "encrypted and can only be read on this phone", not "stored only on this phone", until the file is marked `NSURLIsExcludedFromBackupKey` (and Android `allowBackup`/backup rules are confirmed).
- Certificate pinning: **deferred decision** — strong protection against MITM but can lock users out if certificates rotate badly. Revisit in Phase 10.

### API (target OWASP ASVS L2, OWASP API Top 10)
- Validate every request against a schema; reject unknown fields.
- Authorise every resource access by `user_id` from the verified JWT — never from the request body.
- Postgres Row-Level Security as a backstop.
- Parameterised queries only.
- Rate limits per user and per IP.
- CSV/PDF parsing in an isolated worker with size/time limits (parsers are a classic attack surface).
- Security headers, CORS locked down (mobile app doesn't need browser CORS at all).

### Data
- TLS 1.2+ in transit; KMS encryption at rest for RDS, S3, backups, logs.
- Raw uploaded statements deleted automatically after processing (S3 lifecycle, e.g. 24 h).
- Automated encrypted backups; restore tested quarterly.
- Data retention policy and user-initiated full deletion (DPDP right to erasure) built in the MVP.

### Cloud
- Separate AWS accounts for dev and prod; root user locked away with MFA.
- Human access via IAM Identity Center with MFA; no IAM users with access keys.
- CloudTrail on in all accounts; GuardDuty and Security Hub (evaluate cost); AWS Config basics.
- Secrets in Secrets Manager; rotated; never in env files committed to Git.

### Source code and supply chain
- **The GitHub repo is currently public.** Decide: keep public (portfolio value; free CodeQL; but every mistake is visible) or make private. Either way, assume anything committed is public forever.
- gitleaks pre-commit hook + CI scan; GitHub secret scanning + push protection enabled.
- New dependency checklist: purpose, licence, maintenance activity, download/issue health, native code?, permissions requested, alternatives.
- `.env*` files git-ignored; `.env.example` with fake values only.

## 6. Logging and monitoring

- Structured JSON logs with a request ID; PII and financial fields redacted by a logger allow-list (log only known-safe fields).
- Alarms: 5xx rate, auth failure spikes, unusual export/delete volume, billing anomalies.
- Logs retained ≥ 180 days in ap-south-1 (CERT-In).

## 7. Incident response (lightweight, before launch)

1. Detect (alarm / report) → 2. Contain (revoke tokens, rotate secrets, disable feature flag) → 3. Assess scope → 4. Notify (CERT-In within 6 h where applicable; DPDP Board and affected users as required) → 5. Fix and write a blameless post-mortem.

A one-page runbook and contact list will live in `docs/runbooks/` before production launch.

## 8. AI-specific rules

- Claude and other AI tools never receive real financial data, secrets or production credentials.
- Claude is blocked (via hooks/permissions) from reading `.env*`, keystores and credential files, and from pushing to `main`, force-pushing or deploying to production.
- AI-generated code gets the same review and tests as human code — especially auth, crypto, parsing and authorisation code.
- In-product AI features: separate opt-in consent; aggregated/minimised inputs only; no training on user data; provider data-retention terms reviewed.
