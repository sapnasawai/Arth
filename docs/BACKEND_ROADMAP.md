# Arth — Backend and compliance roadmap

> **Draft for approval (2027-01-02).** How Arth goes from a local-only app to sign-in and sync, what each step needs, and the legal and store formalities along the way. It depends on [ADR 0009](adr/0009-end-to-end-encrypted-sync.md) (end-to-end encrypted sync, proposed). The technology choices are in `TECHNICAL_ARCHITECTURE.md` D5–D11. This is not legal advice: every legal item is checked with a lawyer before it's relied on.

## 1. Principles

1. **Local-first, always.** The app works fully offline. The server is for backup and sync, never required to use Arth.
2. **The server can't read users' money.** Records are encrypted on the phone (ADR 0009), so a breach exposes ciphertext.
3. **Managed services for the dangerous parts.** Sign-in by Firebase Auth or Cognito, managed Postgres with automatic backups. We never build our own auth or crypto.
4. **Nothing reaches real users before its compliance gate passes** (§4).
5. **Small steps.** Each phase is a few PRs and ends with working, tested software.

## 2. Phases

| Step                           | What ships                                                                                                                                                                      | Server?       | Exit criteria                                                                                                                            | Owner actions                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **R0. v1 launch (local-only)** | What's on `main` today                                                                                                                                                          | No            | Closed test with 12+ testers for 14 days; O14 formats checked; real-phone pass (low-end Android, Android ≤10, TalkBack, iPhone app lock) | Play signing, hosted privacy policy, Play forms                  |
| **R1. Encrypted backup file**  | Settings → Back up / Restore: the whole database encrypted with a passphrase, saved through the share sheet (Drive, Files…) and restored on a new phone                         | No            | A round trip restores every record exactly; a wrong passphrase fails safely; tested on both platforms                                    | Approve the crypto dependency review                             |
| **R2. Sync-ready data model**  | Derived account balances (no running totals), tombstone deletes, `updated_at`/version on every synced table, migrations with rollback tests                                     | No            | Every balance identical before and after migration; randomised edit sequences keep totals exact                                          | Approve the migration (high-risk PR)                             |
| **R3. API skeleton (local)**   | Monorepo move (ADR 0002), Fastify API, Postgres in Docker, health check, OpenAPI, integration tests                                                                             | Local only    | CI runs the API tests; nothing deployed                                                                                                  | Approve Fastify, pg, schema and migration libraries              |
| **R4. Sign-in**                | Auth provider chosen (Firebase Auth for phone OTP, or Cognito for email + MFA), sign-up/in/out, token storage in Keychain/Keystore, in-app **account deletion**, age gate (18+) | Dev only      | Logout wipes local data and keys; deletion removes the server account                                                                    | Create the provider project/account; choose phone vs email login |
| **R5. Cloud dev environment**  | AWS Mumbai (ap-south-1), CDK stacks, separate dev/prod accounts, GitHub OIDC deploys to dev, WAF + rate limits, AWS Budgets alarms                                              | Dev           | A fresh environment comes up from code; cost alarm tested                                                                                | Create the AWS accounts; lock down root; billing alerts          |
| **R6. Encrypted sync**         | ADR 0009: data key, recovery phrase, push/pull of encrypted records, conflict handling, "last synced" indicator; behind a setting                                               | Dev → testers | Two-device property tests pass; server DB holds no plaintext (checked by a test); external crypto review done                            | Arrange the crypto review; approve the threat model              |
| **R7. v2 launch**              | Sync to production for testers, then everyone                                                                                                                                   | Prod          | §4 compliance gate fully green                                                                                                           | Legal review; production deploy (owner only)                     |
| **R8. Operations**             | Crash reporting with financial data scrubbed (Crashlytics or Sentry, reviewed), uptime alerts, incident runbook, restore drills                                                 | Prod          | A restore drill and an incident tabletop exercise are done                                                                               | Be reachable for incidents                                       |

R0–R2 need no server and carry no new legal duties. They come first whatever is decided about R3+.

## 3. Challenges for a solo developer, and how this plan handles them

| Challenge                              | Handling                                                                                                                                              |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| A bug lets one user see another's data | E2EE: even then, the data is ciphertext. Plus per-user row checks and tests                                                                           |
| Sync loses or double counts money      | Derived balances (R2), idempotent writes, property tests                                                                                              |
| Forgotten recovery phrase = lost data  | Clear warnings, re-show the phrase on a signed-in device, Export, the R1 backup file                                                                  |
| Being on call alone                    | Small backend surface; the app works offline when the server is down; alerts only for real outages                                                    |
| Cloud bills                            | Lambda + small Postgres; Budgets alarms from day one; no NAT gateways in dev. Expected to be low for a few hundred users (estimate, to confirm in R5) |
| OTP SMS abuse and costs                | Rate limits, WAF, provider-side abuse protection; email login avoids SMS entirely                                                                     |
| Legal duties                           | E2EE shrinks them; a checklist (§4) and one lawyer review before R7                                                                                   |

## 4. Compliance checklist

Status is `todo` until evidence is linked. "Needed by" is the first step that requires it.

| #   | Requirement                                                                                                          | Source                  | Needed by                     | Status                                              |
| --- | -------------------------------------------------------------------------------------------------------------------- | ----------------------- | ----------------------------- | --------------------------------------------------- |
| C1  | Public privacy policy (what's collected, why, retention, rights, contact)                                            | Play, Apple, DPDP       | R0 (update for R4, R6)        | draft in `docs/release/PRIVACY_POLICY.md`           |
| C2  | Play Data safety form and financial-features declaration accurate                                                    | Google Play             | R0 (redo at R4, R6, R8)       | draft in `docs/release/PLAY_LISTING.md`             |
| C3  | Closed test with 12+ testers for 14 days (personal developer accounts)                                               | Google Play             | R0                            | todo                                                |
| C4  | Notice and consent in plain language before collecting account data; withdrawal as easy as giving consent            | DPDP Act s.5–6, Rules   | R4                            | todo                                                |
| C5  | Age gate: 18+ only, avoiding verifiable parental consent                                                             | DPDP Act s.9            | R4                            | todo                                                |
| C6  | In-app **and** web account deletion                                                                                  | Google Play, Apple      | R4                            | todo                                                |
| C7  | Sign in with Apple, if any third-party login is offered on iOS                                                       | Apple                   | R4                            | todo                                                |
| C8  | Grievance contact named in the app and policy; response process                                                      | DPDP Rules              | R4                            | todo                                                |
| C9  | Security safeguards: encryption, access control, logging (logs kept ≈1 year)                                         | DPDP Rules              | R5                            | todo                                                |
| C10 | Breach response plan: tell affected users and the Data Protection Board (detailed report within 72 hours)            | DPDP Rules              | R5                            | todo                                                |
| C11 | Cyber-incident reporting to CERT-In within 6 hours; ICT logs kept 180 days in India; NTP clock sync                  | CERT-In Directions 2022 | R5                            | todo, applicability to confirm (R2 in the register) |
| C12 | Data retention and erasure: delete when the purpose ends or on request                                               | DPDP Act s.8            | R6                            | todo                                                |
| C13 | Arth stays outside RBI scope: never holds, moves or lends money, no bank links                                       | RBI                     | always                        | holds today; lawyer to confirm (R3 in the register) |
| C14 | AI insights aren't investment advice                                                                                 | SEBI                    | before AI features            | todo (R6 in the register)                           |
| C15 | Business identity if needed: DLT SMS registration, Play organisation account, GST once revenue crosses the threshold | TRAI, Play, GST         | R4 if phone OTP is sent by us | todo                                                |
| C16 | Lawyer review of the policy, terms and this checklist                                                                | —                       | before R7                     | todo                                                |

**Timing:** the DPDP Rules were notified in November 2025. Most Data Fiduciary duties apply from about May 2027. In January 2026 MeitY consulted on shortening this, so confirm the current dates before R4.

## 5. Decisions needed from the owner

| #   | Decision                                                                                        | When      | Recommendation                                                      |
| --- | ----------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------- |
| B1  | Accept ADR 0009 (E2EE sync)                                                                     | Before R2 | Accept                                                              |
| B2  | Launch v1 local-only before any backend                                                         | Now       | Yes                                                                 |
| B3  | Crypto implementation: a libsodium binding, or our own small native module over platform crypto | R1        | Dependency review decides                                           |
| B4  | Login: phone OTP (Firebase Auth) or email + MFA (Cognito)                                       | R4        | Decide after v1 feedback; Firebase Auth if users expect phone login |
| B5  | Crash reporting for v1                                                                          | Now       | Play Console vitals only; add a scrubbed SDK in R8                  |

## 6. Related

- `TECHNICAL_ARCHITECTURE.md` D5–D11 and §6 phases (R3–R6 replace Phases 4–7 once this is approved).
- `SECURITY_BASELINE.md`; `docs/research/REGULATORY_REGISTER.md` (R1, R2, R3, R6).
- `docs/release/` for the v1 store and privacy drafts.
