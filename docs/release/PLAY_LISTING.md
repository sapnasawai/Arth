# Google Play — listing, declarations and internal-testing checklist (draft)

> **Status: draft for the owner.** Text matches the app on 2026-12-29. Fields marked `‹…›` need the owner. Policy references are in `research/PUBLISHING_READINESS.md` (P1–P15); nothing here is legal advice.

## Store listing

**App name** (≤ 30): `Arth: Daily Spend Tracker` — check the name/trademark first (P12).

**Short description** (≤ 80):
`Know what you can spend today. Track every rupee — private, on your phone.` (74)

**Full description** (≤ 4000):

```
Arth tells you one thing every morning: how much you can spend today and still stay on budget.

TODAY'S POCKET
Set a monthly budget and Arth works out a daily allowance from what's left, after your upcoming bills. Spend less today and tomorrow's pocket grows.

TRACK EVERY RUPEE, IN SECONDS
• Add a spend in two taps — even ₹10 chai counts
• Income, refunds and transfers between your own accounts, kept out of your spending
• Categories that learn from your corrections
• Back-date anything you forgot

STAY AHEAD OF BILLS
Rent, phone, subscriptions: Arth holds money back for bills that are due, and reminds you when they're overdue.

SEE WHERE IT GOES
Budgets per category, day-by-day and 6-month charts, and a plain-language monthly summary.

AUTOMATIC CAPTURE (OPTIONAL, ANDROID)
Turn it on and Arth notices payments from Google Pay, PhonePe, Paytm and BHIM notifications, and asks you to confirm each one. Nothing counts until you say so.

PRIVATE BY DESIGN
• No sign-up, no bank login, no ads, no analytics
• Your data never leaves your phone — it's encrypted on the device
• App lock with fingerprint or face unlock
• Hide amounts with one tap
• Export to CSV or delete everything at any time

Arth is a tracker. It does not move money, lend, or connect to your bank.
```

**Category:** Finance. **Tags:** budget, expense tracker, personal finance.
**Contact email / website / privacy policy URL:** ‹owner› (policy text: `PRIVACY_POLICY.md`).
**Graphics:** icon `play-icon-512.png` (in this folder). Feature graphic 1024×500 and 2–8 phone screenshots: ‹to capture from a release build with synthetic data›.

## Data safety form (answers to give)

Based on Play's definition — "collect" means transmitting off the device (`PUBLISHING_READINESS.md` P5):

| Question                                                     | Answer                                       |
| ------------------------------------------------------------ | -------------------------------------------- |
| Does your app collect or share any required user data types? | **No**                                       |
| Is all data encrypted in transit?                            | Not applicable (nothing is transmitted)      |
| Can users request data deletion?                             | Yes — in-app "Delete all data" and uninstall |

Conditions this relies on (re-check before every release): no network SDKs, `INTERNET` removed from release builds, database excluded from backup and device transfer (`data_extraction_rules.xml`), no crash reporter.

## Sensitive access

- **Notification listener:** no declaration form exists for it (P5, verified 2026-12-25). Prominent disclosure + affirmative consent are in-app (Settings → Automatic capture → consent screen) before access is requested. Keep that screen in the review screenshots.
- **SMS / Call log:** not requested (P6). **Location / camera / contacts:** not requested.
- **Biometrics:** `USE_BIOMETRIC` via the platform prompt only.

## Declarations

- **Financial features** (P1): Arth offers none of lending, payments processing, banking, crypto or insurance — choose "My app doesn't provide any financial features" only if Play's current list agrees; otherwise "Personal finance / budgeting". ‹owner to confirm on the form›
- **Ads:** No ads. **Target audience:** 18+. **Content rating:** complete the IARC questionnaire (no violence, gambling, user content).
- **Government app:** No. **News app:** No.

## Internal-testing checklist

1. ‹Owner› Create the upload key and Play App Signing; configure `android/app/build.gradle` `release` signing from local properties (never committed). Claude never sees the keystore.
2. Bump `versionCode` / `versionName`.
3. `cd android && ./gradlew bundleRelease` → upload the `.aab` to the internal track.
4. On a Play-installed build verify: first-run onboarding, `FLAG_SECURE` (screenshot blocked, recents blank), app lock, notification access grant, hide amounts, export, delete all data.
5. Add testers by email list; share the opt-in link.
