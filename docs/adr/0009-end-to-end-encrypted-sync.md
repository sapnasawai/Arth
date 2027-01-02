# 0009. End-to-end encrypted sync

- **Status:** Proposed (needs the owner's approval: it shapes the whole backend, auth and data model)
- **Date:** 2027-01-02
- **Deciders:** Sapna Sawai (owner), with Claude as implementer

## Context

Arth v1 is local-only: an encrypted SQLite database on the phone (ADR 0004), with the key held in the Keystore/Keychain and excluded from backups. If the phone is lost or the app is uninstalled, the data is gone. Users will eventually want sign-in, a second device and recovery.

A normal backend stores everyone's spending in a database that Arth's operator can read. For a solo developer this is the largest risk in the project:

- **DPDP Act 2023 / Rules 2025:** Arth becomes a Data Fiduciary for financial data. It must provide security safeguards and breach notification (72 hours to the Board for the detailed report), and penalties for failed safeguards go up to ₹250 crore (`docs/research/REGULATORY_REGISTER.md` R1).
- **One access-control bug, one leaked credential or one misconfigured backup** exposes every user's finances.
- **One person** has to run it, patch it and answer incidents (CERT-In's 6-hour reporting, R2).

We want sync without Arth's server ever being able to read what users spent.

## Decision

Sync is **end-to-end encrypted (E2EE)**. The server stores only encrypted records that it cannot read.

1. **Sign-in and encryption are separate.** A managed provider (Firebase Auth or Cognito: chosen in the auth phase) proves who the user is. It never sees the encryption key.
2. **Key hierarchy.**
   - A random 256-bit **data key** per user, created on the first device, encrypts every record.
   - A **recovery key**, shown once as a recovery phrase for the user to keep, wraps the data key.
   - The server stores only the **wrapped** data key.
   - A new device signs in, asks for the recovery phrase, unwraps the data key, and stores it in the Keystore/Keychain (`THIS_DEVICE_ONLY`, as in ADR 0004).
3. **Record-level encrypted sync.**
   - Each row (spend, transfer, budget, bill, rule, setting…) is serialised to JSON, including its type, and encrypted with an authenticated cipher (AES-256-GCM or XChaCha20-Poly1305), bound to its record ID.
   - The server sees only: account ID, random record ID, a server-assigned version number, a deleted flag, size and timestamps.
   - **Push** sends changed records with the version they were based on. The server rejects stale writes (compare-and-swap); the client pulls, merges and retries.
   - **Pull** asks for everything since the last version seen.
   - **Writes are idempotent** (same record ID + same content = no-op), so retries never duplicate a spend.
4. **Conflicts are per record**, and the last write accepted by the server wins. Money is protected by rule 5, not by clever merging.
5. **Prerequisite: no synced running totals.** Today `accounts.balance_paise` is updated incrementally on every spend or transfer. If two devices each adjust it, one adjustment is lost. Before sync ships, balances must be **derived**: the opening balance plus the sum of entries, computed locally. This needs a migration and its own PR and tests.
6. **Deletes are tombstones** (a deleted flag that syncs), not hard deletes, so a delete on one phone reaches the others.
7. **The server does no financial computation.** Today's pocket, budgets, insights and capture parsing stay on the device, where they already are.

## Alternatives considered

- **Normal server-side storage** (Postgres, encrypted at rest with KMS, as in `TECHNICAL_ARCHITECTURE.md` D6). It is simpler to build, supports server-side insights, a web app and support lookups, and gives easy password-reset recovery. Rejected: the operator and any attacker who gets in can read every user's finances. That is the highest-consequence risk Arth could carry, and it lands on one person.
- **E2EE with server key escrow** (the server can recover the key after a password reset). Rejected: if the server can decrypt, a breach can too. It's normal storage with extra steps.
- **Encrypted backup file only, no server** (the user saves it to Drive, Files or similar). Not rejected: it's **roadmap step R1** and ships first. It doesn't give automatic multi-device sync, so it doesn't replace this ADR.
- **The user's own cloud as the store** (Google Drive app folder, iCloud). Rejected for now: Drive's restricted scopes need Google's OAuth verification, there are two different platform APIs, and there's no shared conflict model. Worth revisiting if running a server turns out to be too costly.
- **CRDT sync libraries** (Automerge, Yjs). Rejected: heavy dependencies built for collaborative text. Per-record last-write-wins with derived totals is enough for one person's ledger.
- **Build our own sign-in.** Rejected: password storage, reset flows and MFA are exactly where solo projects get breached.

## Consequences

- **A breach of the server exposes ciphertext and metadata, not spending.** Security and legal impact drop sharply. DPDP still applies: the account email/phone and encrypted data are still personal data, so notice, consent, deletion, a grievance contact and breach procedures remain. Whether a ciphertext-only breach needs notifying is a **lawyer question**; assume yes until answered.
- **A forgotten recovery phrase means unrecoverable data**, unless another signed-in device still holds the key. The UI must make this very clear, offer "show my recovery phrase again" on a signed-in device, and keep Export working. Later option: passkey-based key wrapping.
- **No server-side features on plaintext:** no web dashboard without the key in the browser, no server-side AI, no support staff reading data. Future AI insights run on-device, or send a minimal, user-approved excerpt per request (a separate decision; `TECHNICAL_ARCHITECTURE.md` D11 and R6).
- **The backend becomes small:** auth verification, a `records` table keyed by user, a `keys` table for the wrapped key, and the push/pull endpoints. Much less Postgres schema and migration risk than mirroring every money table.
- **Account deletion is simple:** delete the user's rows and wrapped key. Play and Apple both require in-app deletion.
- **The data model must change first:** derived balances (rule 5), tombstones (rule 6), and an `updated_at` or version on every synced table.
- **Dependencies need review** (none chosen here):
  - an authenticated cipher and a key-derivation function (Argon2id isn't in the platform APIs; PBKDF2 is);
  - candidates: a libsodium binding, or a small native module over CryptoKit (iOS) and `javax.crypto` (Android) with no new package;
  - plus the auth provider's SDK.
- `TECHNICAL_ARCHITECTURE.md` D5–D8 and D11 stay the plan for the API, database and cloud. This ADR changes **what** the database holds.

## Risks

- **Bad cryptography.** Mitigated by using only vetted primitives through a reviewed library or platform API, never custom constructions, published test vectors in CI, a written threat model before code, and an external review before launch.
- **Data loss from the recovery model.** Mitigated by a clear onboarding warning, recovery-phrase re-display, Export, and the R1 backup file. Measured by support requests; if it's common, revisit with passkeys.
- **Silent sync divergence** (devices disagree). Mitigated by derived totals, idempotent writes, property tests with randomised two-device edit sequences, and a "last synced" indicator.
- **Metadata leakage:** record counts and timing reveal activity patterns. Accepted, and stated in the privacy policy.
- **Scope creep:** sync is the hardest part of the roadmap. It ships behind a setting, to testers first.

## References

- `docs/BACKEND_ROADMAP.md`: phases, compliance checklist and owner actions.
- ADR 0004 (encrypted local storage, key handling), ADR 0007 (transfers: balances currently applied incrementally).
- `docs/TECHNICAL_ARCHITECTURE.md` D5–D11; `docs/SECURITY_BASELINE.md`; `docs/research/REGULATORY_REGISTER.md` R1, R2, R6.
- DPDP Rules 2025 as notified, November 2025 (PIB, checked 2027-01-02): https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
