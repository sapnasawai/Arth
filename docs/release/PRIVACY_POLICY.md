# Arth — Privacy policy (draft for owner and legal review)

> **Status: draft.** Written to match what the app does on 2026-12-29 (local-only, no backend). It has **not** been reviewed by a lawyer; DPDP Act duties for on-device processing are an open question (`research/REGULATORY_REGISTER.md` R1). Before publishing: fill in the `‹…›` placeholders, host it at a public URL (Play requires one), and re-check it after every change to data flows.

_Last updated: ‹date of publication›_

Arth ("the app") is a personal finance tracker made by ‹developer name› ("we"). This policy explains what the app does with your information.

## The short version

- **Everything you enter stays on your phone.** Arth has no account, no server and no cloud sync. We never receive your data.
- **No ads, no analytics, no tracking, no selling of data.** The app contains no advertising or analytics SDKs.
- **You can delete everything** at any time from Settings → Delete all data, or by uninstalling the app.

## What the app stores, and where

The app stores what you type or confirm: spends and income (amount, category, note, date), budgets, recurring bills, accounts you add (a name, an optional last four digits, a starting balance you type), transfers between them, category rules, and your settings (theme, hide amounts, app lock).

This information is kept **only on your device**, in a database encrypted with SQLCipher. The encryption key is held in the Android Keystore / iOS Keychain. It is excluded from device and cloud backups and from device-to-device transfer, so it does not leave your phone that way either.

Arth never asks for bank logins, card numbers, UPI PINs or OTPs, and you should never enter them.

## Optional: reading payment notifications (Android only)

If — and only if — you turn on **automatic capture** and grant Android's _notification access_, Arth reads notifications from **Google Pay, PhonePe, Paytm and BHIM** only, to spot payments you made. Notifications from every other app are ignored without being read or stored.

- A detected payment is shown to you in a review list. **It is not added to your spending until you confirm it.**
- The notification text is parsed on your phone. Only the fields needed for the spend (amount, merchant name, time) are kept, in an encrypted on-device queue, until you confirm or dismiss them. Nothing is sent anywhere.
- You can turn this off any time in Settings, and revoke access in Android's settings.

## App lock

If you turn on app lock, Arth asks your phone's built-in biometric or screen-lock check to unlock the app. Arth never sees or stores your fingerprint, face data or PIN; the operating system only tells Arth whether the check passed.

## Export

Settings → Export creates a CSV file of your transactions and hands it to the share sheet. Where it goes after that is your choice; once it leaves the app it is outside Arth's protection.

## Data we collect

**None.** Arth does not transmit personal or financial data off your device. Release builds of the Android app do not request internet access.

## Children

Arth is not directed at children under 18.

## Changes

If the app's data handling changes (for example, if optional sync is added), we will update this policy and the in-app disclosures **before** the change ships, and ask for consent where required.

## Contact

Questions or requests: ‹contact email›.
