# Regulatory register (India)

> Follows the evidence standard in [README.md](README.md). Last updated: 2026-12-19.
>
> **Every entry below is `unverified`.** These claims were written into our docs from general knowledge on 2026-11-30 and 2026-12-19 without sources. Treat them as questions until a primary source is recorded. This is not legal advice.

## Claims already in our docs

| # | Claim (as written) | Appears in | Type (expected) | Applies? | Priority | Status |
|---|---|---|---|---|---|---|
| R1 | The DPDP Act 2023 and the DPDP Rules 2025 require notice and consent, purpose limitation, security safeguards, breach notification, access/correction/erasure rights and a grievance officer. The rules are being phased in. | `SECURITY_BASELINE.md` §2 | Law | Yes, once real users' data is processed | **High** (before any real user) | unverified |
| R2 | CERT-In Directions (2022): report certain incidents within 6 hours, keep ICT logs for 180 days in India, sync clocks to NTP. | `SECURITY_BASELINE.md` §2, §6 | Regulator direction | Conditional: which entities and systems are covered? | Medium (before backend) | unverified |
| R3 | Arth isn't an RBI-regulated entity while it only displays user-provided data. | `SECURITY_BASELINE.md` §2, `PRODUCT_BRIEF.md` §6 | Law / regulator scope | Yes | **High** | unverified, likely `needs-lawyer` |
| R4 | Getting bank data through Account Aggregator needs Arth to be, or partner with, a regulated Financial Information User. | `SECURITY_BASELINE.md` §2, ADR 0005 (PR #16) | Regulator framework | Future | Low (not planned) | unverified |
| R5 | Moving money or lending needs licences. | `PRODUCT_BRIEF.md` §6 | Law | No, out of scope | Low | unverified |
| R6 | Giving investment advice is SEBI-regulated. | `PRODUCT_BRIEF.md` §6 | Law | Conditional: where do AI "insights" end and advice begin? | Medium (before AI insights) | unverified |
| R7 | Handing a `upi://pay` intent to the user's UPI app, where the user approves with their PIN, doesn't make Arth a payment system participant, and NPCI rules on third-party apps starting UPI intents "should be checked". | ADR 0005 (PR #16) | NPCI rules | **Yes**: Scan & Pay | **High** (before Scan & Pay ships) | unverified |
| R8 | Becoming a UPI payment app (TPAP) needs NPCI approval and a sponsor bank. | ADR 0005 (PR #16) | NPCI rules | No, rejected option | Low | unverified |

## Questions not yet in any doc

| # | Question | Why it matters | Priority |
|---|---|---|---|
| Q1 | Does the DPDP Act apply to data that stays **only on the user's device** and is never sent to Arth? | Today's app is fully on-device. The answer shapes the privacy policy and consent flow. | High |
| Q2 | What are the DPDP rules on children's data and verifiable parental consent, and does Arth need age gating? | App store age rating and onboarding | Medium |
| Q3 | Do any RBI or NPCI rules govern parsing UPI QR codes or showing merchant details from them? | Scan & Pay | Medium |
| Q4 | What disclaimers, if any, should "safe to spend" and insights carry so they aren't read as financial advice? | Trust, and R6 | Medium |
| Q5 | Are there rules on how money apps may present or mimic bank and UPI branding (trademarks, NPCI/UPI logo use)? | Store listing and Scan & Pay UI | Medium |

## Verified entries

*None yet.* When an item is verified, move it here with its source, the date checked and its applicability, using the template below:

```markdown
### R1. <claim>
- Source: <URL, section> · Checked: YYYY-MM-DD · Type: … · Status: verified | needs-lawyer
- Applies to Arth: …
- What it means we must do: …
- Open questions: …
```
