# 0005. Capturing spends automatically, without bank links

- **Status:** Proposed. The owner agreed to the direction on 2026-12-19. The camera/QR library is still to be chosen, and each later step gets its own review.
- **Date:** 2026-12-19
- **Deciders:** Sapna Sawai (owner), with Claude as reviewer

> **Update 2026-12-25: research changes step 1.** NPCI's UPI Consolidated Circular (18 Sep 2026) bars intent payments to personal (P2P) QRs and to offline non-verified merchants (cl. 7.9). It also expects intents to come from a merchant's own app (cl. 2.5) and forbids altering QR and intent values (cl. 2.8). So the "Pay via Arth" hand-off would be **declined for most QRs people scan**, and rebuilding the link (as `buildUpiPaymentUrl` does) conflicts with cl. 2.8. Whether Arth would be operating a payment system is `needs-lawyer`. Details are in `docs/research/REGULATORY_REGISTER.md` (R7, Q3, Q5).
>
> **Owner decision 2026-12-25:** step 1 (Scan & Pay) is **paused**. Step 2 (Android notification capture) is next, after `/research` on Play's notification-access policy (P5) and its own design ADR. Steps 3–4 are unchanged.

## Context

Manual logging fails because people forget. The owner wants capture to be **as automatic as possible** and **free of App Store / Google Play restrictions**, so that Arth stays part of the user's day.

A direct bank link in India means the RBI **Account Aggregator** framework. The receiving app generally has to be a regulated entity or partner with one, which is a legal project and not only an engineering one.

Constraints:
- **iOS** gives no app access to payments made in other apps.
- **Android** restricts the SMS permission in Google Play.

## Decision

Build capture in this order. Each step is optional for the user and parsed **on the device only**.

1. **Scan & Pay via Arth** (iOS + Android).
   - The user scans a UPI QR in Arth. Arth reads the payee, merchant category and any fixed amount, then hands a `upi://pay` link to the user's UPI app (GPay, PhonePe, Paytm…), where they approve it with their UPI PIN.
   - **Arth never moves money**, so it stays out of payment licensing.
   - On return, Arth records the spend with the merchant name and a category guessed from the merchant category code.
     - **Android:** the UPI app returns a status.
     - **iOS:** it can't, so Arth asks "Did the payment go through?"
   - QR parsing (`src/core/upi.ts`) supports `upi://` links and EMVCo BharatQR. It validates the checksum, treats the QR as untrusted input, and passes signed fixed-amount links through unchanged.
2. **Android notification capture** (opt-in).
   - Reads "Paid ₹X to …" notifications from UPI and bank apps through Notification Access.
   - Not a Play-restricted permission, but it needs prominent disclosure and must be core to the app. Re-check the policy before release.
3. **iOS Shortcuts automation.**
   - A one-time, user-created automation forwards bank messages to an Arth App Intent.
   - Supported by Apple. Needs native Swift.
4. **Evening reminder:** "Today: ₹X across N spends — anything missed?"
5. **Later:** Account Aggregator, through a regulated partner, after legal review.

**Rejected:**
- Reading SMS (Play-restricted; impossible on iOS).
- Gmail parsing (restricted OAuth scope with a paid security assessment).
- Becoming a UPI payment app (TPAP: needs NPCI approval and a bank partner).

## Consequences

- Payments made **through Arth** are captured automatically on both platforms, which also builds the habit of opening Arth.
- Payments made directly in other apps are captured automatically **on Android only** (step 2). On iOS they rely on step 3 or manual entry.
- **Scan & Pay** needs a camera/QR library (pending owner choice and dependency review) and a small in-house native module per platform for the UPI hand-off. That module is in-house because the available libraries are thin and the code touches payments.
- **Testing:** Scan & Pay can only be fully tested **on a real phone with real UPI apps**. The owner will make small (₹1) test payments; simulators can't run UPI apps.
- **Known risks:**
  - UPI apps may block intent-started payments to individuals; shop QRs are the reliable case.
  - NPCI rules for third-party apps starting UPI intents should be checked.
  - Google ML Kit (Android barcode scanning) needs a Play Data-safety declaration.
- Each step adds a permission or a data flow, so each gets its own PR, a threat-model note and an update to `SECURITY_BASELINE.md`.
