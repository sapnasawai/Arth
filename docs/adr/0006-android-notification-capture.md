# 0006. Android notification capture: design

- **Status:** Accepted on 2026-12-25. The owner took the recommendations for O11–O13 (see `docs/STATUS.md` §3). O14 (format templates) is an open owner action.
- **Date:** 2026-12-25
- **Deciders:** Sapna Sawai (owner), with Claude as reviewer
- **Builds on:** ADR 0005 step 2 (the owner chose it on 2026-12-25), ADR 0004 (encrypted storage), and `research/PUBLISHING_READINESS.md` P5 (go with conditions).

## Context

When someone pays in GPay, PhonePe, Paytm or their bank app, the app posts a notification such as "Paid ₹20 to …". If Arth reads these, **with permission and only on the phone**, spends are captured automatically wherever people pay, with no change in habit. This is the most automatic option that stays within store rules; SMS reading is ruled out.

Constraints from the research:
- prominent in-app disclosure and affirmative consent before access starts
- the allow-list must be enforced in code
- nothing may leave the device
- Android 15 redacts OTP notifications
- sideloaded builds need "restricted settings" allowed first
- the Android system can start the listener while the React Native app isn't running

## Proposed design

1. **In-house native listener, no third-party library.** A small Kotlin `NotificationListenerService` in `android/`.
   - It checks the posting app against an **allow-list of package names** and drops everything else immediately: no storage, no logging.
   - It keeps only what parsing needs: package, title, text and post time.
   - Libraries for this are thin, and this code touches sensitive data, so it should be ours and reviewed.
2. **Hand-over to the app (decision O12).** The listener can run while the app is closed, so it can't call JavaScript directly. It writes each allow-listed notification to a small **native queue encrypted with an Android Keystore key**.
   - When Arth opens, JavaScript drains the queue, parses each item with a pure TypeScript parser in `src/core` (unit-tested in Jest), and stores results in the SQLCipher database (ADR 0004).
   - Raw text is deleted as soon as it's parsed.
3. **Parser (`src/core`).**
   - Extracts amount (to paise), direction (paid or received), payee text and time from known formats for each app.
   - Anything it can't parse confidently is **dropped, never guessed**.
   - Handles redacted or empty text (Android 15).
   - Payee names from notifications are display text, not verified identities.
4. **Confirmation (decision O11).** Captured spends either wait in a "Review" list for a one-tap confirm, or are added automatically with an easy undo. See O11 for the recommendation.
5. **Duplicates (revised 2026-12-25 after the financial review, before this ADR was merged).**
   - **Only exact repeats are dropped:** the same app, amount and posted time, as when a notification is re-posted or the listener reconnects.
   - **The same amount moments apart is kept and flagged** as a possible duplicate, because two genuine ₹20 chais can be 90 seconds apart. The original "treat as one payment" rule would have silently under-counted.
   - A capture matching a hand-logged spend (same amount within 15 minutes) is offered as "already logged?".
   - Nothing is ever merged automatically.
   - **Transfers and card-bill payments** are dropped by the parser until a `transfer` kind exists (`FINANCIAL_DOMAIN.md` F1).
6. **Consent flow.**
   - The feature is off by default and offered in normal use (for example after a few manual entries, and in Settings).
   - A dedicated disclosure screen names the apps it reads from, what it extracts, that it stays only on this phone, and how to turn it off.
   - "Allow and open settings" or "Not now" buttons. Then Arth deep-links to notification access and re-checks the state on return.
   - Matching text goes into the Play listing and the privacy policy.
7. **No transmission.**
   - `allowBackup="false"` is already set.
   - **To verify:** add `dataExtractionRules` so the database and queue are also excluded from Android 12+ device-to-device transfer. I believe `allowBackup="false"` alone doesn't cover that, but it's unverified.
   - No crash reporter may capture content.
   - Data safety: no collection for these data types (P5).
8. **Testing without real money data.**
   - Debug builds also allow notifications from `com.android.shell`, so synthetic notifications posted with `adb shell cmd notification post …` exercise the full path on the emulator.
   - Parser fixtures are written by hand from **format templates with fake values**.
   - Real payment notifications are never copied into the repo, logs or fixtures.

### Native listener as built (B1, 2026-12-26)

The listener is in `android/app/src/main/java/com/arth/capture/`. A TurboModule (`src/native/NativeNotificationCapture.ts`, codegen; no new dependency) exposes `isAccessGranted`, `openAccessSettings`, `readQueue` and `acknowledge`.

The app drains the queue on start and on every return to the foreground (`useCaptureDrain`). Items are acknowledged only after ingest commits.

How it meets the requirements below:
- **Req. 1:** the allow-list is checked on `sbn.packageName` before any extras are read.
- **Req. 2:** `com.android.shell` needs both `BuildConfig.DEBUG` and `allowTestSource: __DEV__`.
- **Req. 3:** messages, MessagingStyle, group summaries, ongoing and progress notifications are dropped. On Android 12+, `default_filter_types="alerting|silent"` also stops conversations and ongoing notifications from being delivered at all.
- **Req. 4:**
  - AES-256-GCM with a non-exportable Keystore key, one file per item, in `noBackupFilesDir`.
  - At most 200 items, kept for 7 days.
  - Ids from JavaScript are pattern-checked, so they can't name other files.
  - `data_extraction_rules.xml` excludes every domain from both cloud backup and device transfer. Android's docs say `allowBackup="false"` doesn't stop device-to-device transfer on some Android 12+ devices (verified 2026-12-26: developer.android.com/about/versions/12/behavior-changes-12).
- **Req. 5:** this deliberately differs from the requirement. Text over 500 characters is **dropped, not cut short**, because cutting it could remove the word ("failed", "reversed") that marks it as not a spend. `postedAt` is UTC ISO with milliseconds.
- **Req. 6:** redacted text is queued as empty, and the parser drops it.
- **Req. 7:** no logging. Errors are swallowed, and promise rejections carry generic messages only.
- **Req. 8:** `BIND_NOTIFICATION_LISTENER_SERVICE` is declared on an exported service, so only the system can bind it.
  - Restricted-settings behaviour is still unverified, because the emulator build isn't sideloaded.
  - The consent screen is B2. Until B2, access can only be granted through system settings or `adb`, so nothing is collected without a deliberate user action.

### Screens as built (B2, 2026-12-26)

- **Settings → Automatic capture.**
  - When off: "Set up" opens the disclosure screen (`CaptureSetupScreen`).
  - When on: review (with the pending count) and "Turn off in Android settings".
  - On iOS: an explanation that iPhone has no equivalent.
- **The disclosure** names the four apps, what is kept (amount, payee, time; never the text), that data stays on this phone, and how to turn capture off. It also warns that Android's own dialog will say Arth can read *all* notifications. "Allow and open settings" opens Arth's own toggle in system Settings, pinned to the system app. Access is re-checked when the user returns.
- **Review list** (`ReviewCapturesScreen`, plus a Home card when anything is waiting):
  - Each item shows the exact amount, payee, source app and IST time, any duplicate warning, and category and account choices preset from quick-add defaults.
  - **Add** creates the expense with the payee as merchant, or the category name if there's no payee. **Not a spend** dismisses it.
- Not built: offering capture after a few manual entries (§6). Today it's offered only in Settings.

### Requirements for the native listener (from the security review, 2026-12-25)

The TypeScript half (parser, `captured_spends`, capture repository) landed first. The Kotlin half must also:

1. **Allow-list on the system package name.** Check `StatusBarNotification.getPackageName()` before reading any extras. Never check anything taken from the notification's content.
2. **Debug test source:** `com.android.shell` is allowed only when both `BuildConfig.DEBUG` and `__DEV__` are true. Native code never rewrites a package name.
3. **Drop notifications that carry other people's text:** chat notifications (`CATEGORY_MESSAGE` or MessagingStyle), group summaries, and ongoing or progress notifications. Pass the channel ID and category across the bridge if possible, so a later version can allow-list by channel.
4. **The queue:**
   - Encrypt it with a non-exportable Keystore key, in no-backup storage.
   - Add `dataExtractionRules` that exclude both the queue and the database.
   - Cap the number of entries and add a time limit.
   - Delete an item only after ingest has committed.
5. **Send clean data:** cap title and text natively at 500 characters each, and send `postedAt` as UTC ISO-8601 with milliseconds.
6. **Redacted text** is passed through as empty. Never try to recover it another way, such as accessibility or extra extras.
7. **No logging** of notification content or parsed fields anywhere: Logcat, crash reports or analytics, and not in debug builds either.
8. **Declarations:**
   - `BIND_NOTIFICATION_LISTENER_SERVICE` on a correctly exported service, called out in the PR for Data safety and the disclosure screen.
   - Verify behaviour with restricted settings.
   - The consent screen comes before any access.
9. **Third-party data:** if payee or merchant text ever reaches an AI feature or a backend, treat it as untrusted input and as third-party personal data.

## Alternatives considered

- **SMS reading:** Play-restricted (SMS/Call Log policy) and impossible on iOS. Rejected by the owner.
- **Accessibility service scraping UPI app screens:** Play's Accessibility API policy is strict, and screen scraping is fragile and invasive. Rejected.
- **Parse in Kotlin and store straight into SQLCipher:** this avoids the queue, but duplicates the parser in two languages and needs native access to the database key. It's the fallback if O12's queue proves unreliable.
- **A third-party notification-listener React Native library:** thin, little maintained, and would handle sensitive data. Rejected in favour of about 150 lines of our own Kotlin.

## Consequences

- Automatic capture for Android users who opt in. iOS relies on ADR 0005 step 3 (Shortcuts) and manual entry.
- New native code in `android/` (Kotlin) that we maintain. Needs `security-reviewer` and `financial-reviewer` before merge.
- Parser coverage depends on knowing each app's notification format, and formats change without notice. Unknown formats are dropped, so misses are possible but wrong amounts aren't.
- **Verification is split:**
  - the full pipeline on the emulator with synthetic `adb` notifications
  - real-world format coverage only on the owner's own phone, by the owner
  - real notification content never leaves that phone or enters the repo
