---
name: adr
description: Frames a significant Arth decision (architecture, data model, security, dependency choice, product scope) as options with trade-offs and a recommendation, then drafts the Architecture Decision Record once the owner decides. Use before any decision CLAUDE.md says must not be made silently, or when the owner asks to record a decision.
argument-hint: "[decision to make or record]"
---

# Decision → ADR

Decision: **$ARGUMENTS**

## 1. Frame it (before the owner decides)

- **Problem:** what forces a decision now, and what happens if we don't decide.
- **Facts vs assumptions:** list what's verified (code, docs, sources with dates) separately from what's assumed.
- **Options:** at least two real ones, plus "do nothing / defer" where that's viable. For each, give the trade-offs: complexity, cost, security and privacy, financial correctness, reversibility, effect on later phases, and what the owner would need to learn.
- **Recommendation**, with the reason, and what would change your mind.
- Check `docs/adr/` and `docs/STATUS.md` for earlier decisions this touches. Never silently contradict an accepted ADR. Propose superseding it instead.

Present this and **wait** for the owner's decision. Don't write code that assumes an answer.

## 2. Record it (after the owner decides)

- Next number: look at `docs/adr/README.md`'s index.
- Write `docs/adr/NNNN-short-title.md` from the template in `docs/adr/README.md`: Status, Date (today, absolute), Deciders, Context, Decision, Alternatives considered, Consequences, Risks, References.
- Status is `Proposed` until the owner says it's accepted. Add it to the index table.
- If it supersedes an ADR: change only the old ADR's status line to `Superseded by NNNN`.
- Update `docs/STATUS.md` (remove it from "Waiting on the owner") and any doc that now conflicts with it.
- One page at most. Details go in the PR or `docs/TECHNICAL_ARCHITECTURE.md`.
