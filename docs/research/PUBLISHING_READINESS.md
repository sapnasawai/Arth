# Publishing readiness (Google Play and App Store)

> Follows the evidence standard in [README.md](README.md). Last updated: 2026-12-19.
>
> **Nothing here has been researched yet.** This is the checklist of what must be checked against the **current** official policies before the first store upload (Phase 10), plus earlier checks where a feature depends on a policy. Mark each item `verified` with its source and the date checked.

Where to look (official only):
- Google Play: Developer Policy Center and Play Console Help (`support.google.com/googleplay/android-developer`).
- Apple: App Review Guidelines (`developer.apple.com/app-store/review/guidelines`) and App Privacy details (`developer.apple.com/app-store/app-privacy-details`).

| # | Requirement area | Why it may apply to Arth | Needed by | Status |
|---|---|---|---|---|
| P1 | **Financial features declaration** (Play) and any finance-app rules (both stores) | Arth is a personal finance app. Find out exactly which categories and declarations apply to a tracker with no lending or money movement. | Before first upload | not researched |
| P2 | **Data safety form** (Play) and **App Privacy labels** (Apple) | Must match what the app actually collects. Today it's on-device only. ML Kit (if adopted for QR) may add declarations (ADR 0005, PR #16). | Before first upload, and after every data-flow change | not researched |
| P3 | **Privacy policy** | Required by both stores. Content must match reality and DPDP (R1). | Before first upload | not researched |
| P4 | **Account deletion** | Both stores have rules when apps offer account creation. Arth has no accounts yet (local app lock), so check whether "delete all data" is enough. | When sign-in arrives | not researched |
| P5 | **Notification access** (Android, ADR 0005 step 2, PR #16) | Sensitive access. Check whether it's restricted, and what prominent disclosure and core-functionality rules require. | Before that feature starts | not researched |
| P6 | **SMS / Call Log permissions** (Play) | Owner decision: not used. Confirm we never request them, including through a dependency. | Every dependency review | not researched |
| P7 | **Camera permission** and purpose strings (iOS `NSCameraUsageDescription`, Android runtime permission) | Scan & Pay | Before the Scan & Pay UI | not researched |
| P8 | **Payments rules** (Apple guideline on payments, Play Payments policy) | Scan & Pay hands off to UPI apps for real-world goods. Confirm this is outside in-app purchase rules. | Before Scan & Pay ships | not researched |
| P9 | **Third-party SDK requirements** (Apple privacy manifests and required-reason APIs; Play SDK policies) | Every native dependency. `ios/Arth/PrivacyInfo.xcprivacy` already exists. | Before first upload | not researched |
| P10 | **Target API level** (Play) and **minimum Xcode/SDK** (Apple) | Store upload gates change yearly | Before first upload | not researched |
| P11 | **Developer accounts:** organisation vs individual, D-U-N-S, India-specific verification, cost | Affects who the "seller" is, and possibly the legal structure | Before first upload | not researched |
| P12 | **Name and trademark** for "Arth" in both stores | Open question in `PRODUCT_BRIEF.md` §9 | Before the store listing | not researched |
| P13 | **Age rating** and children's data (Q2 in the regulatory register) | Questionnaire on both stores | Before first upload | not researched |
| P14 | **Encryption export compliance** (Apple) | Arth uses SQLCipher. Check whether standard-encryption exemptions apply. | Before first upload | not researched |
