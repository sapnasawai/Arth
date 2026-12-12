# 0003. Defer React Native Paper to Phase 3

- **Status:** Accepted
- **Date:** 2026-12-12
- **Deciders:** Sapna Sawai (owner), with Claude as reviewer

## Context

Proposal D2 in `TECHNICAL_ARCHITECTURE.md` recommended an in-house Arth design system (`src/ui`) wrapping React Native Paper. The approved dashboard v1 plan builds its own small set of primitives (tokens, text, cards, simple View-based charts) with no UI library. Paper's main value is complex, accessible components — text inputs, dialogs, menus, pickers — which aren't needed until the forms in Phase 3 (manual transactions, budgets, import).

## Decision

Don't install React Native Paper now. Build the Arth design system in `src/ui` from React Native primitives and design tokens. Revisit Paper at the start of Phase 3, when forms arrive, with a fresh dependency review. Screens keep importing only from `src/ui`, so adopting Paper later stays an internal change.

## Alternatives considered

- **Install Paper now (original D2 recommendation)** — accessible components immediately, but adds a dependency and Material theming the current screens don't use.
- **Never use a toolkit** — zero dependencies and maximum learning, but accessible inputs, dialogs and menus are expensive to build and test well; left open for the Phase 3 review.
- **gluestack-ui or Tamagui** — still the alternatives listed in D2; reconsidered alongside Paper in Phase 3.

## Consequences

- No UI library dependency for now; `src/ui` primitives must handle accessibility (labels, roles, dynamic type, contrast) themselves.
- Phase 3 starts with a UI-toolkit decision: Paper, an alternative, or continuing in-house — recorded as a new ADR.
