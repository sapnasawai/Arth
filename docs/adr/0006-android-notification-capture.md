# 0006. Android notification capture: design

- **Status:** Proposed. Waiting on owner decisions O11–O14 in `docs/STATUS.md` §2.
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
5. **Duplicates.** One payment can produce notifications from both the UPI app and the bank app. Items with the same amount within a short window are treated as one payment. A captured spend that matches a manually logged one (same amount and time window) is offered as "already logged?" and never silently double-counted.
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
