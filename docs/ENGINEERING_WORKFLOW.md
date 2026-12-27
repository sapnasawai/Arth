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

## 4. Branch protection on `main` (applied 2026-12-27)

- Require a PR before merging (no direct pushes), **enforced for admins too**.
- Required status check: **Type-check, lint, test**. After this automation PR merges, also require **Android build**, **Secret scan** and **Risk gate**. A check can only be required once its workflow exists on `main`, otherwise every PR would wait for it forever.
- Force-pushes and deletion of `main` are blocked.
- Conversation resolution is required.
- Merged branches are deleted automatically. A stacked PR whose base branch is deleted is retargeted to `main` by GitHub. This is what prevents a repeat of the #5–#7 incident.
- Not required: branches up to date with `main` (it would force a rebase of every open PR after each merge), and linear history (stacked PRs merge with merge commits).

### Risk gate and controlled auto-merge

Risk is decided by **which files a PR changes**, never by an AI's judgement (`scripts/riskPaths.js`, `.github/workflows/risk-gate.yml`):

| Risk | Files | How it merges |
|---|---|---|
| **High** | `src/core`, `src/data` (storage, migrations, keychain), app lock, native capture bridge, `android/`, `ios/`, `package*.json`, configs, `.github/`, `.claude/`, `scripts/`, `CLAUDE.md`, ADRs, security/financial/architecture docs, anything named "migration" | Risk gate fails until **the owner** reviews it and adds the `owner-approved` label. The owner merges. |
| **Low** | UI screens and components, wording, tests, other docs | If labelled `auto-merge` and not a draft, the workflow turns on GitHub auto-merge. GitHub merges only once every required check passes. |

- The gate runs on `pull_request` and classifies with the copy of `scripts/riskPaths.js` from the **base commit** (main), never the PR's. A PR that edits the gate touches `.github/`, which counts as high risk. We first used `pull_request_target`, but GitHub blocks that event on public repositories by default (2026-12-27). Remaining limit: a PR could rewrite the workflow's steps. That shows in the diff, and only the owner can push same-repo branches.
- Claude may add the `auto-merge` label. Claude never adds `owner-approved` and never runs a merge. The guard hook blocks both.
- An empty file list counts as high risk (fails closed).

> As a solo developer GitHub won't let you approve your own PR, so "required approvals" is set to 0 — the required CI checks and your manual review are the gate.

## 5. Continuous Integration (GitHub Actions)

| Job | Runs on | When |
|---|---|---|
| Lint (ESLint) + format check (Prettier) | Linux | Every PR |
| Type check (`tsc --noEmit`) all workspaces | Linux | Every PR |
| Unit tests (Jest) + coverage report | Linux | Every PR |
| API integration tests (Postgres container) | Linux | PRs touching `services/` or `packages/` |
| Secret scanning (gitleaks) ✅ | Linux | Every PR |
| Dependency audit (`npm audit`, Dependabot alerts) | Linux | Every PR + weekly |
| Static analysis (CodeQL — free on public repos) | Linux | Every PR + weekly |
| Android debug build ✅ (arm64 only, for speed) | Linux | Every PR |
| Risk gate ✅ | Linux | Every PR (see §4) |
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
