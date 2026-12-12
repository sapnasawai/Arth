# 0002. Keep the app at the repo root until Phase 4

- **Status:** Accepted
- **Date:** 2026-12-12
- **Deciders:** Sapna Sawai (owner), with Claude as reviewer

## Context

`TECHNICAL_ARCHITECTURE.md` plans a monorepo (`apps/mobile`, `services/api`, `packages/*`, `infra/`) and originally scheduled moving the React Native app into `apps/mobile` in Phase 1. Meanwhile, dashboard and navigation work started in parallel worktrees using a `src/` folder at the repo root. Moving the app touches Metro, CocoaPods and Gradle paths and nearly every file, which would conflict with all in-flight branches. There is still only one package — the backend arrives in Phase 4.

## Decision

Keep the app at the repo root with `src/` (`src/core`, `src/ui`, `src/features`, `src/navigation`) until Phase 4. Do the move to `apps/mobile` as its own PR at the start of Phase 4, when the second package (`services/api`) is created. Domain code in `src/core` stays pure TypeScript so it can move to `packages/core` unchanged.

## Alternatives considered

- **Move now (original plan)** — the monorepo exists from day one, but it causes merge conflicts with every open branch and adds workspace tooling before there's anything to share.
- **Never move; separate repos for the backend** — simpler tooling, but loses shared domain code and types between app and API, which the architecture relies on.

## Consequences

- No workspace tooling needed yet; paths stay as React Native's defaults.
- The Phase 4 move PR must update Metro `watchFolders`, Podfile and Gradle paths, CI and `CLAUDE.md`, and be built and run on both platforms before merge.
- Until then, docs that mention `apps/mobile/...` mean the same path under the repo root.
