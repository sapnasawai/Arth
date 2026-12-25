# Regulatory register (India)

> Follows the evidence standard in [README.md](README.md). Last updated: 2026-12-25.
>
> **Entries are `unverified` unless listed under "Verified entries" below.** These claims were written into our docs from general knowledge on 2026-11-30 and 2026-12-19 without sources. Treat them as questions until a primary source is recorded. This is not legal advice.

## Claims already in our docs

| # | Claim (as written) | Appears in | Type (expected) | Applies? | Priority | Status |
|---|---|---|---|---|---|---|
| R1 | The DPDP Act 2023 and the DPDP Rules 2025 require notice and consent, purpose limitation, security safeguards, breach notification, access/correction/erasure rights and a grievance officer. The rules are being phased in. | `SECURITY_BASELINE.md` §2 | Law | Yes, once real users' data is processed | **High** (before any real user) | unverified |
| R2 | CERT-In Directions (2022): report certain incidents within 6 hours, keep ICT logs for 180 days in India, sync clocks to NTP. | `SECURITY_BASELINE.md` §2, §6 | Regulator direction | Conditional: which entities and systems are covered? | Medium (before backend) | unverified |
| R3 | Arth isn't an RBI-regulated entity while it only displays user-provided data. | `SECURITY_BASELINE.md` §2, `PRODUCT_BRIEF.md` §6 | Law / regulator scope | Yes | **High** | unverified, likely `needs-lawyer` |
| R4 | Getting bank data through Account Aggregator needs Arth to be, or partner with, a regulated Financial Information User. | `SECURITY_BASELINE.md` §2, ADR 0005 (PR #16) | Regulator framework | Future | Low (not planned) | unverified |
| R5 | Moving money or lending needs licences. | `PRODUCT_BRIEF.md` §6 | Law | No, out of scope | Low | unverified |
| R6 | Giving investment advice is SEBI-regulated. | `PRODUCT_BRIEF.md` §6 | Law | Conditional: where do AI "insights" end and advice begin? | Medium (before AI insights) | unverified |
| R7 | Handing a `upi://pay` intent to the user's UPI app, where the user approves with their PIN, doesn't make Arth a payment system participant, and NPCI rules on third-party apps starting UPI intents "should be checked". | ADR 0005 (PR #16) | NPCI rules | **Yes**: Scan & Pay | **High** (before Scan & Pay ships) | **verified + needs-lawyer** (2026-12-25, see below) |
| R8 | Becoming a UPI payment app (TPAP) needs NPCI approval and a sponsor bank. | ADR 0005 (PR #16) | NPCI rules | No, rejected option | Low | unverified |

## Questions not yet in any doc

| # | Question | Why it matters | Priority |
|---|---|---|---|
| Q1 | Does the DPDP Act apply to data that stays **only on the user's device** and is never sent to Arth? | Today's app is fully on-device. The answer shapes the privacy policy and consent flow. | High |
| Q2 | What are the DPDP rules on children's data and verifiable parental consent, and does Arth need age gating? | App store age rating and onboarding | Medium |
| Q3 | Do any RBI or NPCI rules govern parsing UPI QR codes or showing merchant details from them? | Scan & Pay | Medium — **verified** (2026-12-25, see below) |
| Q4 | What disclaimers, if any, should "safe to spend" and insights carry so they aren't read as financial advice? | Trust, and R6 | Medium |
| Q5 | Are there rules on how money apps may present or mimic bank and UPI branding (trademarks, NPCI/UPI logo use)? | Store listing and Scan & Pay UI | Medium — **verified + needs-lawyer** (2026-12-25, see below) |

## Verified entries

**How the NPCI sources were read (2026-12-25):** `npci.org.in` refuses scripted downloads (HTTP 403). The PDFs were fetched with a web tool and their text extracted locally. The quotes below were then checked word for word against that extracted text. Nothing here is legal advice.

### R7. Handing a scanned QR to the user's UPI app as an "intent"
- **Sources:**
  - NPCI, *UPI Consolidated Circular* NPCI/UPI/CC/01 v1.0, issued **18 Sep 2026**, https://www.npci.org.in/uploads/UPI_Consolidated_Circular_f9c023a0ef.pdf. It merges all UPI operating circulars up to 31 Jul 2026 (cl. 1.4).
  - The Payment and Settlement Systems Act 2007 (RBI consolidated text, https://rbi.org.in/Scripts/PublicationsView.aspx?id=21042).
  - RBI Master Direction on Payment Aggregators (15 Sep 2025, updated 11 Nov 2026), https://rbi.org.in/Scripts/BS_ViewMasDirections.aspx?Id=12896.
  - Checked 2026-12-25.
- **Type:** NPCI operating rules (the authorised payment system operator, under the PSS Act; cl. 1.1). They bind banks, PSPs and UPI apps, not Arth directly, but the UPI apps Arth hands off to enforce them. The PSS Act is law; the PA Master Direction is a regulator direction.
- **What the sources say:**
  - **Cl. 7.9:** "Payee PSP shall not allow intent-based transactions for offline non-verified merchants. Additionally, Payer PSP shall ensure that P2P intent-based transactions are not allowed."
  - **Cl. 7.2 / 7.8:** small merchants are "P2PM", and "Verified Merchant" status needs ₹50 crore turnover or a listed segment. In practice, most shop QRs are offline and non-verified.
  - **Cl. 2.5:** UPI apps respond to "an Intent call initiated by a Merchant's application". Annexure A defines Intent as communication between "the Merchant's application and UPI Applications". Arth is not a merchant's app.
  - **Cl. 2.8:** QR and intent values must follow NPCI's deep-linking specifications and are "not altered, except where expressly permitted".
- **What it means for Arth (interpretation):**
  - As designed in ADR 0005, Scan & Pay would be **declined for personal (P2P) QRs and for most shop QRs**, which are offline and non-verified.
  - `buildUpiPaymentUrl` (`src/core/upi.ts`) rebuilds the link and adds our own `tr`. That conflicts with cl. 2.8's "not altered" for the UPI apps that receive it, and it drops any merchant signature.
  - Nothing found makes merely *opening* a UPI app unlawful.
- **Status:** the NPCI rules are **verified**. Whether Arth "operates a payment system" (PSS Act s.4) or acts as a payment aggregator or gateway is **`needs-lawyer`**. Questions to ask:
  1. "Does an app that parses a UPI QR and opens the user's UPI app via a `upi://pay` intent, without handling funds, credentials or settlement, 'operate a payment system' under s.4 of the PSS Act 2007, or act as a PA or PG under RBI's 2025 PA Master Direction?"
  2. "Can NPCI's Consolidated Circular (cl. 2.5, 2.8, 7.9) be enforced against, or create liability for, a non-participant app that initiates intents?"
- **Could not verify:**
  - A current NPCI-hosted UPI deep-linking specification. Only a 2017 draft hosted on a third-party site was read; its §1.3 requires an "source of intent could not be verified" warning for unsigned intents.
  - Any written GPay, PhonePe or Paytm policy on intents from non-merchant apps.

### Q3. Rules on parsing UPI or BharatQR codes, or showing merchant details from them
- **Sources:**
  - RBI circular RBI/2020-21/59, DPSS.CO.PD.No.497/02.14.003/2020-21 (22 Oct 2020), https://www.rbi.org.in/scripts/FS_Notification.aspx?Id=11987&fn=9&Mode=0.
  - UPI Consolidated Circular cl. 2.4, 2.13–2.15.
  - Checked 2026-12-25.
- **Type:** regulator direction, plus NPCI operating rules addressed to participants.
- **What the sources say:**
  - UPI QR and Bharat QR "shall continue" as the interoperable QR codes. The circular is addressed to payment system operators.
  - **Cl. 2.15:** "names captured from QR codes or User-defined names are not displayed as the Beneficiary's name for transaction purposes". The verified name comes from the payee PSP (cl. 2.13–2.14).
- **What it means for Arth:**
  - No rule was found that stops a non-participant from parsing a QR.
  - NPCI treats the name printed in a QR as **untrusted**. Arth can't get the verified name, so any payee name shown must be labelled as unverified (for example "Name on QR, not verified").
- **Status:** verified for the documents read. NPCI's Procedural Guidelines and QR technical specifications weren't publicly reachable.

### Q5. UPI, BHIM and NPCI names and logos
- **Sources:**
  - NPCI *BHIM UPI Brand Guidelines* (file dated 3 Nov 2026), https://www.npci.org.in/uploads/BHIM_UPI_Brand_guideline_November_2026_075e44f4af.pdf.
  - UPI Consolidated Circular cl. 13.1.
  - Checked 2026-12-25.
- **Type:** trademark, plus NPCI rules for participants.
- **What the sources say:**
  - "The BHIM UPI and Fast-Forward mnemonics are the copyrighted and trademarked properties of NPCI. No part of the mnemonics or artwork may be reproduced by any means or in any form whatsoever without written permission."
  - "Powered by UPI Logo must be used at all places where UPI API's are being called." Arth calls no UPI APIs, so showing that logo would be misleading.
- **What it means for Arth:** **don't use UPI or BHIM logos** in the app or the store listing without NPCI's written permission (brand@npci.org.in).
- **Status:** logos **verified**. Descriptive *word* use is **`needs-lawyer`**: "Is descriptive use of 'UPI' (e.g. 'Pay with your UPI app') in app UI and the store listing permissible nominative use under the Trade Marks Act 1999 without NPCI permission?"

Template for further entries:

```markdown
### R1. <claim>
- Source: <URL, section> · Checked: YYYY-MM-DD · Type: … · Status: verified | needs-lawyer
- Applies to Arth: …
- What it means we must do: …
- Open questions: …
```
