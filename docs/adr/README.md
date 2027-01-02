# Architecture Decision Records

An ADR is a short note recording one significant decision: the situation, what we chose, what we rejected, and what it costs us. It keeps the _why_ next to the code, so later changes are made knowingly instead of by accident.

## Rules

- One decision per file: `NNNN-short-title.md`, numbered in order.
- Write it in the same PR that makes the change (or right after the owner approves it).
- Once **Accepted**, don't edit the decision. To change it, write a new ADR that supersedes the old one, and set the old one's status to `Superseded by NNNN`.
- Keep it short — a page at most. Detail belongs in `docs/TECHNICAL_ARCHITECTURE.md` or the PR.

## Template

```markdown
# NNNN. Title

- **Status:** Proposed | Accepted | Superseded by NNNN
- **Date:** YYYY-MM-DD
- **Deciders:** …

## Context

What situation or problem forces a decision?

## Decision

What we chose, stated plainly.

## Alternatives considered

Each option and why it wasn't chosen.

## Consequences

What gets easier, what gets harder, and what we must now do.

## Risks

What could go wrong with this decision, and how we'd notice.

## References

Docs, sources (with date checked), related ADRs and PRs.
```

ADRs written before these two sections were added cover risks and references inside Context and Consequences.

## Index

| #                                                      | Decision                                               | Status   |
| ------------------------------------------------------ | ------------------------------------------------------ | -------- |
| [0001](0001-navigation-animation-gesture-libraries.md) | Navigation, animation and gesture libraries            | Accepted |
| [0002](0002-defer-monorepo-move-to-phase-4.md)         | Keep the app at the repo root until Phase 4            | Accepted |
| [0003](0003-defer-react-native-paper-to-phase-3.md)    | Defer React Native Paper to Phase 3                    | Accepted |
| [0004](0004-encrypted-local-storage.md)                | Encrypted on-device storage with op-sqlite (SQLCipher) | Accepted |
| [0005](0005-automatic-capture-without-bank-links.md)   | Capturing spends automatically, without bank links     | Proposed |
| [0006](0006-android-notification-capture.md)           | Android notification capture: design                   | Accepted |
| [0007](0007-transfers.md)                              | Transfers between own accounts                         | Proposed |
| [0008](0008-react-native-svg.md)                       | react-native-svg for icons and the pocket arc          | Proposed |
| [0009](0009-end-to-end-encrypted-sync.md)              | End-to-end encrypted sync                              | Proposed |

The earlier proposals in `TECHNICAL_ARCHITECTURE.md` (D1–D11) become ADRs when each one is acted on.
