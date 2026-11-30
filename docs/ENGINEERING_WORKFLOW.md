# Arth — Engineering Workflow

> Status: **Draft for approval** · Last updated: 2026-11-30

## 1. Branching strategy: GitHub Flow (trunk-based, short-lived branches)

```
main ──●────────●────────●────────●──▶   (always releasable, protected)
        \      /  \      /  \     /
         feat/…    fix/…    chore/…      (live hours to a few days)
```

- `main` is protected and always in a working state.
- All work happens on a short-lived branch, merged via Pull Request (PR).
- Branch names: `feat/<short-desc>`, `fix/…`, `chore/…`, `docs/…`, `refactor/…`, `test/…`, `infra/…`.
- Releases are **tags** on `main` (`mobile-v0.3.0`, `api-v0.3.0`), not branches. A `release/x.y` branch is cut only if a store hotfix is needed while `main` has moved on.

**Alternative considered — GitFlow** (`develop`, `release/*`, `hotfix/*`): designed for scheduled releases with large teams. For one developer it adds merges and confusion without benefit. GitHub Flow is what most modern teams use and teaches the same PR discipline.

## 2. Commit messages: Conventional Commits

```
feat(budgets): add daily safe-to-spend calculation
fix(import): handle DD/MM/YYYY dates in HDFC CSV
chore(deps): bump react-navigation to 7.x
```

Benefits: readable history, automatic changelogs, automatic version bumps later.

## 3. Pull requests

Every PR:

1. Is small (aim < 400 changed lines, one concern).
2. Uses the PR template: **What / Why / How tested / Screenshots / Security impact / Docs updated?**
3. Passes CI (below).
4. Gets a review — from you, plus an automated Claude review as a second pair of eyes (never a replacement for your own understanding).
5. Is **squash-merged** so `main` has one clean commit per change.

## 4. Branch protection on `main` (to set up in Phase 0)

- Require a PR before merging (no direct pushes — including by admins).
- Require status checks to pass.
- Require branches to be up to date before merging.
- Require linear history; block force-pushes and deletion.
- Require conversation resolution.

> As a solo developer GitHub won't let you approve your own PR, so "required approvals" is set to 0 — the required CI checks and your manual review are the gate.

## 5. Continuous Integration (GitHub Actions)

| Job | Runs on | When |
|---|---|---|
| Lint (ESLint) + format check (Prettier) | Linux | Every PR |
| Type check (`tsc --noEmit`) all workspaces | Linux | Every PR |
| Unit tests (Jest) + coverage report | Linux | Every PR |
| API integration tests (Postgres container) | Linux | PRs touching `services/` or `packages/` |
| Secret scanning (gitleaks) | Linux | Every PR |
| Dependency audit (`npm audit`, Dependabot alerts) | Linux | Every PR + weekly |
| Static analysis (CodeQL — free on public repos) | Linux | Every PR + weekly |
| Android debug build | Linux | PRs touching `apps/mobile` |
| iOS build | macOS | Nightly / before release (macOS minutes cost 10× on private repos) |
| CDK synth + diff | Linux | PRs touching `infra/` |

Security hygiene for CI itself: third-party actions pinned to commit SHA; least-privilege `GITHUB_TOKEN`; AWS access via **OIDC** (no long-lived AWS keys stored in GitHub).

## 6. Continuous Delivery

```
PR merged to main
   └─▶ CI green
        ├─▶ API + infra auto-deploy to DEV (via OIDC role)
        └─▶ Android internal build artefact

Tag api-vX.Y.Z
   └─▶ GitHub Environment "production" — waits for YOUR manual approval
        └─▶ deploy to PROD → smoke tests → auto-rollback on failure

Tag mobile-vX.Y.Z
   └─▶ Fastlane builds signed AAB / IPA
        └─▶ Play Console internal track / TestFlight
             └─▶ you promote to production manually in the stores
```

- **Database migrations** run as a separate step before the new API code, and must be backward compatible (expand → migrate → contract), so rollback is always possible.
- Mobile versions: semantic version (`0.3.0`) + ever-increasing build number.
- Store accounts are paid: Google Play (one-time US$25), Apple Developer (US$99/year). Not needed until Phase 10.

## 7. Definition of Done

A change is done only when:

- [ ] It works on a real run (simulator/emulator or deployed dev env), not just compiles.
- [ ] Tests exist for new behaviour and pass in CI.
- [ ] Docs/ADRs updated if architecture or behaviour changed.
- [ ] No secrets, real financial data or PII in code, tests, logs or screenshots.
- [ ] Security impact considered in the PR description.
- [ ] You can explain what the code does and why (see `LEARNING_ROADMAP.md`).

## 8. Architecture Decision Records (ADRs)

Each significant decision gets a short file `docs/adr/NNNN-title.md` with: Context · Decision · Alternatives · Consequences · Status. ADRs are never edited after acceptance — a new ADR supersedes an old one. This keeps a history of *why*, not just *what*.

## 9. Versioning and tooling baseline

- `.nvmrc` pins Node; `package-lock.json` is always committed; `npm ci` in CI.
- Dependency updates via Dependabot (free, built into GitHub), grouped weekly. *Alternative:* Renovate — more configurable.
- `CODEOWNERS`, PR template and issue templates added in Phase 0.
- Work tracking: GitHub Issues + a GitHub Project board (free).
