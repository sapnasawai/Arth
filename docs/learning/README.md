# Learning notes

The goal is that the owner can explain, change and debug every part of Arth without AI. Phase goals and how understanding is demonstrated are in [LEARNING_ROADMAP.md](../LEARNING_ROADMAP.md).

## How Claude explains things

For significant decisions, and whenever asked, Claude uses this shape (the `/explain` skill):

1. **The crux:** the idea in 2–3 plain lines.
2. **Why it matters:** how it connects to Arth.
3. **Future connection:** where this knowledge helps beyond Arth.
4. **Technical details:** only when needed or asked. Risks are never left out to keep it short.

Then Claude asks 1–3 questions to check understanding. If the owner says "I don't understand", Claude stops the task and explains before continuing.

## Learn from Arth's own code

Concepts already in the codebase, with the best file to read first:

| Concept | Read | Ask yourself |
|---|---|---|
| Money as integer paise | `src/core/money.ts` | Why does `assertPaise` check the running total too? |
| Time zones and month boundaries | `src/core/dates.ts` and its tests | Which month does 00:30 IST on 1 Jan belong to? |
| Discriminated unions | `src/core/types.ts` (`Transaction`) | What stops an income from having a category? |
| Pure functions and testability | `src/core/dailyAllowance.ts` | Why is `now` a parameter? |
| Encryption at rest, keys in Keychain/Keystore | `src/data/security/databaseKey.ts`, ADR 0004 | What happens to the data if the key is lost? |
| Migrations | `src/data/db/migrations.ts` | Why must a shipped migration never be edited? |
| Validating external data | `src/data/repositories/rows.ts` | Why validate rows from our *own* database? |
| Atomic updates (database transactions) | `src/data/repositories/transactionRepository.ts` | What goes wrong if the balance update fails halfway? |
| Untrusted input parsing | `src/core/upi.ts` (PR #16) | What could a malicious QR code try to do? |
| CI and supply-chain hygiene | `.github/workflows/ci.yml` | Why are actions pinned to commit SHAs? |

## Journal

Every ~2 weeks, the owner adds a short entry to `journal.md` in this folder: what I learned, what's still unclear, what to revisit. Claude can prompt for it during `/handover`, but the owner writes it.
