# Publishing readiness (Google Play and App Store)

> Follows the evidence standard in [README.md](README.md). Last updated: 2026-12-25.
>
> **Partly researched (2026-12-25):** P1, P2, P5, P7, P8 and P15 have findings below; the rest are not researched yet. This is the checklist of what must be checked against the **current** official policies before the first store upload (Phase 10), plus earlier checks where a feature depends on a policy. Mark each item `verified` with its source and the date checked.

Where to look (official only):
- Google Play: Developer Policy Center and Play Console Help (`support.google.com/googleplay/android-developer`).
- Apple: App Review Guidelines (`developer.apple.com/app-store/review/guidelines`) and App Privacy details (`developer.apple.com/app-store/app-privacy-details`).

| # | Requirement area | Why it may apply to Arth | Needed by | Status |
|---|---|---|---|---|
| P1 | **Financial features declaration** (Play) and any finance-app rules (both stores) | Arth is a personal finance app. Find out exactly which categories and declarations apply to a tracker with no lending or money movement. | Before first upload | partly verified (see below) |
| P2 | **Data safety form** (Play) and **App Privacy labels** (Apple) | Must match what the app actually collects. Today it's on-device only. ML Kit (if adopted for QR) may add declarations (ADR 0005, PR #16). | Before first upload, and after every data-flow change | partly verified: ML Kit (see below) |
| P3 | **Privacy policy** | Required by both stores. Content must match reality and DPDP (R1). | Before first upload | not researched |
| P4 | **Account deletion** | Both stores have rules when apps offer account creation. Arth has no accounts yet (local app lock), so check whether "delete all data" is enough. | When sign-in arrives | not researched |
| P5 | **Notification access** (Android, ADR 0005 step 2, PR #16) | Sensitive access. Check whether it's restricted, and what prominent disclosure and core-functionality rules require. | Before that feature starts | verified, go with conditions (see below) |
| P6 | **SMS / Call Log permissions** (Play) | Owner decision: not used. Confirm we never request them, including through a dependency. | Every dependency review | not researched |
| P7 | **Camera permission** and purpose strings (iOS `NSCameraUsageDescription`, Android runtime permission) | Scan & Pay | Before the Scan & Pay UI | verified (see below) |
| P8 | **Payments rules** (Apple guideline on payments, Play Payments policy) | Scan & Pay hands off to UPI apps for real-world goods. Confirm this is outside in-app purchase rules. | Before Scan & Pay ships | verified + open question (see below) |
| P9 | **Third-party SDK requirements** (Apple privacy manifests and required-reason APIs; Play SDK policies) | Every native dependency. `ios/Arth/PrivacyInfo.xcprivacy` already exists. | Before first upload | not researched |
| P10 | **Target API level** (Play) and **minimum Xcode/SDK** (Apple) | Store upload gates change yearly | Before first upload | not researched |
| P11 | **Developer accounts:** organisation vs individual, D-U-N-S, India-specific verification, cost | Affects who the "seller" is, and possibly the legal structure | Before first upload | not researched |
| P12 | **Name and trademark** for "Arth" in both stores | Open question in `PRODUCT_BRIEF.md` §9 | Before the store listing | not researched |
| P13 | **Age rating** and children's data (Q2 in the regulatory register) | Questionnaire on both stores | Before first upload | not researched |
| P14 | **Encryption export compliance** (Apple) | Arth uses SQLCipher. Check whether standard-encryption exemptions apply. | Before first upload | not researched |
| P15 | **iOS URL-scheme queries** (`LSApplicationQueriesSchemes`) | Detecting which UPI apps are installed | Before any UPI hand-off on iOS | verified (see below) |

## Findings (checked 2026-12-25)

These pages show no publication date, so the date they were checked is what counts.

- **P1 — Financial features declaration (Play).**
  - "All developers that have an app published on Google Play must complete the Financial features declaration" (https://support.google.com/googleplay/android-developer/answer/13849271). Categories include "Mobile payments and digital wallets", "Money transfer and wire services" and "Other". Apps without financial features still declare "My app doesn't provide any financial features".
  - The Financial Services policy's India section covers digital lending only (…/answer/9876821).
  - *Which category Arth picks is the owner's product decision.*
- **P2 — Google ML Kit (if adopted for QR scanning).**
  - ML Kit sends Google device and app information, per-installation identifiers, performance metrics and error codes "used for diagnostics and usage analytics". It encrypts them in transit and doesn't pass them to third parties. "You are solely responsible for deciding how to respond to Google Play's Data safety section form" (https://developers.google.com/ml-kit/android-data-disclosure, updated 14 May 2025).
  - The terms (https://developers.google.com/ml-kit/terms, updated 14 May 2025):
    - Images and results stay on the device.
    - Usage metrics are sent.
    - "You are responsible for informing users of your app about Google's processing of ML Kit metrics data."
    - Governed by the Google APIs Terms of Service, so **proprietary, not open source**.
  - **If adopted:** declare it in Data safety and mention it in the privacy policy.
  - *Open: whether the metrics can be switched off.*
- **P7 — Camera.**
  - Apple 2.5.14: camera use needs explicit consent.
  - VisionKit `DataScannerViewController`: iOS 16+, A12 Bionic or later (`isSupported`), and it requires `NSCameraUsageDescription`.
  - Google's **code scanner** (`play-services-code-scanner`) scans codes "without requiring your app to request camera permission". The UI runs in Google Play services and image processing stays on the device. It needs API 23+ and Google Play services (https://developers.google.com/ml-kit/vision/barcode-scanning/code-scanner).
  - *Unverified: VisionKit in the iOS Simulator; the code scanner on emulators.*
- **P8 — Payments.**
  - Apple 3.1.3(e): physical goods and services consumed outside the app "must use purchase methods other than in-app purchase", so a UPI hand-off for real-world goods is allowed as a payment method.
  - Play's Payments policy excludes physical goods and peer-to-peer payments from Play billing.
  - **Open, `needs-lawyer` or ask App Review:** Apple 3.2.1(viii) says apps for "money management should be submitted by the financial institution performing such services and must have necessary licensing". Does an on-device budgeting app, with or without a UPI hand-off, count?
- **P15 — `LSApplicationQueriesSchemes`.**
  - Needed only for schemes passed to `canOpenURL`. The limit is 50 entries (25 for apps linked on iOS 27+). "open(_:options:completionHandler:) … isn't constrained by the LSApplicationQueriesSchemes requirement" (UIKit `canOpenURL(_:)` documentation).
  - *Unverified: the app-specific schemes for GPay, PhonePe and Paytm; none of them publishes these.*
- **P5 — Android notification access (ADR 0005 step 2), checked 2026-12-25.**
  - **No dedicated declaration (partly verified).** Play's *Permissions and APIs that Access Sensitive Information* (https://support.google.com/googleplay/android-developer/answer/16558241) lists the permissions with their own requirements or declaration forms: photos and videos, all files, SMS/Call Log, location, package visibility, Accessibility, install packages, body sensors, and more. **Notification listener access is not among them.** This was confirmed word for word for the first ~60% of the page; the remainder was seen only as a tool summary that agrees.
  - **General rule (verified):** access "must be necessary for the app's core functionalities".
  - **User Data policy, Prominent Disclosure & Consent (verified, https://support.google.com/googleplay/android-developer/answer/10144311).** Reading payment notifications means accessing "financial and payment information", so:
    - The disclosure must be **in the app, in normal use**, describe the data and how it's used, and not be merged with unrelated disclosures.
    - Consent needs an **affirmative action**: navigating away isn't consent, and no auto-dismiss. It must come **before** access starts.
    - This applies even when processing stays on the device ("accessed or collected").
  - **Data safety (verified, https://support.google.com/googleplay/android-developer/answer/10787469).** "'Collect' means transmitting data from your app off a user's device". Data "only processed locally on the user's device and not sent off device does not need to be disclosed." So on-device-only capture means *no collection* for these data types, **as long as nothing leaves the device**: no cloud backup, device transfer or crash reports carrying it.
  - **Android platform (verified, developer.android.com):**
    - No runtime dialog: send the user to `Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS` (guard against a missing activity), then check `isNotificationListenerAccessGranted` on resume.
    - Wait for `onListenerConnected()`.
    - There's **no package filter**, so the allow-list must be enforced in code.
    - **Android 15:** untrusted listeners can't read notification content "where an OTP has been detected" (`RECEIVE_SENSITIVE_NOTIFICATIONS` isn't available to third-party apps).
    - Listeners don't work on low-RAM devices running Android ≤ 10, or in work profiles.
  - **Restricted settings (verified, Android 16 CDD §9.8).** Notification access for **sideloaded** APKs needs "Allow restricted settings" from App Info first. Play installs are unaffected, so use Play internal testing for testers.
  - **Stalkerware/spyware (verified definitions, …/answer/9888380).** These target sending data to a third party or monitoring *another* person. Opt-in self-tracking that stays on the device is outside them as written.
  - **Unverified:**
    - exactly what Android 15+ redacts beyond OTPs
    - Android 13, 14 and 16 listener changes
    - whether Play reviewers look harder at listener apps in practice
    - Apple: an explicit statement that no cross-app notification API exists, and that Shortcuts personal automations can pass text to an App Intent
  - **`needs-lawyer`:**
    - whether OS-level cloud backup counts as Arth "transmitting" data (we avoid the question by excluding the database from backup)
    - which Financial features declaration category applies
    - DPDP notice and consent duties for on-device processing (R1, Q1, not yet researched)

