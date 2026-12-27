# CLAUDE.md — Arth

Arth is an AI-first personal finance app for India (React Native + TypeScript; later a Node/Fastify API on AWS). It is **security-sensitive**: it handles financial data. The owner is also using it to learn end-to-end engineering, so act as a principal engineer and mentor — explain decisions, don't just produce code.

This file holds the rules. The reasoning and detail live in `docs/` — read the relevant doc before working in that area instead of guessing:

| Area | Source of truth |
|---|---|
| **What's true right now**: in-flight work, owner decisions pending, known issues, last handover | `docs/STATUS.md` (read at session start) |
| Product scope, MVP, non-goals | `docs/PRODUCT_BRIEF.md` |
| Architecture, decisions, repo layout, roadmap | `docs/TECHNICAL_ARCHITECTURE.md` |
| Branches, PRs, CI/CD, Definition of Done | `docs/ENGINEERING_WORKFLOW.md` |
| Data classification, threat model, controls | `docs/SECURITY_BASELINE.md` |
| How Claude, hooks, skills and agents are used | `docs/AI_ENGINEERING.md` |
| Learning goals per phase | `docs/LEARNING_ROADMAP.md` |
| Accepted decisions | `docs/adr/` (index in `docs/adr/README.md`) |
| Money rules as implemented, known correctness gaps, data provenance | `docs/FINANCIAL_DOMAIN.md` |
| Regulatory, app-store and product evidence (sources, dates, status) | `docs/research/` |
| Learning notes and the explanation format | `docs/learning/` |

If this file and a doc disagree, stop and ask — don't pick one silently.

## Current state (update as phases complete)

- **Phases 0–1 done; Phase 3 (local MVP) next.** A single React Native 0.88.1 app at the repo root (`App.tsx`, `android/`, `ios/`, `src/`). Navigation shell with four tabs; Reanimated, Worklets and Gesture Handler installed (ADR 0001).
- The Home tab is the dashboard (`src/features/dashboard`), read from an **encrypted on-device SQLite database** (`src/data`, ADR 0004). Development builds seed synthetic data into an empty database; release builds start empty. Design system in `src/ui` (ADR 0003), domain logic in `src/core`.
- Storage rules: schema changes are new migrations in `src/data/db/migrations.ts` (never edit a shipped one); validate rows when reading (`rows.ts`); test SQL in Jest via `src/data/testing/nodeSqliteDatabase.ts` (Node's built-in SQLite).
- Product priority: fast daily spend logging (even ₹10–20), then transactions list, settings, app lock. Auth is a local app lock for now; real sign-in arrives with the backend (Phase 5).
- App code lives in `src/` (`core`, `ui`, `features`, `navigation`). The monorepo layout (`apps/`, `services/`, `packages/`, `infra/`) is **deferred to Phase 4** (ADR 0002) — don't write code against paths that don't exist.
- App ID is `in.arthapp.app` on both platforms (Android `namespace` stays `com.arth`, the Kotlin package). iOS builds on the iPhone simulator and Android on an emulator — verify every UI change on **both**; there is no separate iOS branch.
- No backend, no AWS resources, no real users, no real data.

## Commands

```sh
npm ci                 # install exactly from lockfile
npm run typecheck      # tsc --noEmit
npm run lint           # ESLint
npm run format:check   # Prettier (code files)
npm test               # Jest
npm start              # Metro
npm run android | ios  # run app
bundle install && (cd ios && bundle exec pod install)  # iOS native deps, after npm ci or native changes (Homebrew Ruby)
```

On-device checks: `adb` (Android) and `xcrun simctl` (iOS: install, launch, screenshot — needs `--display=1` on the foldable iPhone Duo simulator). For tapping and reading the UI on either platform use `npx -y agent-device@0.22.2` (Callstack, approved as a dev tool; not a project dependency): `open in.arthapp.app --platform ios|android`, then `press`/`find`/`snapshot` by accessibility label. On Android always pass `--metro-host localhost --metro-port 8081` (after `adb reverse tcp:8081 tcp:8081`): with only `--metro-port`, agent-device saves `10.0.2.2:8081` as the app's dev-server host — which doesn't reach Metro here — and re-applies it on later opens. iOS needs only `--metro-port 8081`. With two matching elements (e.g. a header button and its wrapper), select by role: `press 'role=button label="Add spend"'`. Each worktree needs its own `npm ci` and `pod install`.

CI (`.github/workflows/ci.yml`) runs typecheck, lint, format check, test, an Android debug build and a secret scan on every PR to `main`. Run the first four locally before saying work is done. The risk gate (`.github/workflows/risk-gate.yml`) decides from the changed files whether a PR needs the owner (see `docs/ENGINEERING_WORKFLOW.md` §4).

## Non-negotiable rules

1. **Never** commit to, push to, or merge into `main`. Never force-push. Never rewrite published history.
2. **Never** deploy to production or touch production resources. Production actions are done by the owner.
3. **Never** use, request, generate or store real financial data, bank credentials, card numbers, account numbers, OTPs or production data. Use synthetic data only — in code, tests, fixtures, screenshots, logs and prompts.
4. **Never** read or print secrets (`.env*`, keystores, `*.p12`, provisioning profiles, `~/.aws`). Never commit secrets. The repo is **public**.
5. **Never** install, upgrade or remove a dependency without approval (see Dependencies).
6. **Never** make an architectural decision silently. Present options + trade-offs + recommendation and wait.
7. **Never** claim something works because it compiles. "Done" means it ran and tests pass (see Definition of Done in `ENGINEERING_WORKFLOW.md`).
8. Ask before `git commit`, `git push`, opening a PR, or any action outside the repo — unless the owner has already said to in the current task.

## Git and pull requests

- Start every task from an up-to-date `origin/main` on a new branch: `feat/…`, `fix/…`, `chore/…`, `docs/…`, `refactor/…`, `test/…`, `infra/…` (kebab-case, short).
- One concern per branch. Target < 400 changed lines per PR; split larger work into stacked steps and say so up front.
- Prefer unstacked PRs off `main`. If stacking is unavoidable, tell the owner to merge bottom-up and delete each merged branch (so GitHub retargets the next PR to `main`), and check every PR's base before it merges — stacked PRs #5–#7 once merged into their base branches instead of `main`.
- Commits use Conventional Commits: `type(scope): imperative summary` — e.g. `feat(budgets): add daily limit calculation`. Explain the *why* in the body when it isn't obvious.
- Stage specific files, not `git add -A`; review `git diff --staged` before committing.
- PRs: fill in `.github/pull_request_template.md` fully, including the Security and privacy section. Open as draft if anything is unverified, and say what.
- Claude never merges PRs, approves its own work, or bypasses failing checks. If CI fails, fix the cause — don't skip, disable or loosen a check without approval.
- Controlled auto-merge (owner decision 2026-12-27): Claude may add the `auto-merge` label to a **low-risk** PR (per the risk gate). GitHub then merges it only after every required check passes. Claude never adds `owner-approved`, never runs `gh pr merge`, and never labels a PR it knows to be high risk.
- Parallel agents follow the coordinator model in `docs/AI_ENGINEERING.md` (task board `docs/TASKS.md`, file ownership, draft PRs).
- If the working tree has changes Claude didn't make, leave them alone and mention them.

## Parallel work and worktrees

- **One task = one branch = one worktree.** Never let two agents or sessions edit the same working tree.
- Any agent that edits files runs in an isolated git worktree (Agent tool `isolation: "worktree"`, or `claude --worktree`), on its own branch created from `origin/main`. Read-only work (search, review, planning) doesn't need a worktree.
- The main checkout belongs to the owner; parallel agents don't switch its branch or change its files.
- Each worktree needs its own `npm ci` (and `pod install` for iOS). Don't share or symlink `node_modules`.
- Parallel tasks must not touch the same files. If they would, run them one after another.
- Report each worktree's branch and status when done; remove worktrees after their PR is merged or abandoned.

## Architecture conventions

Follow `docs/TECHNICAL_ARCHITECTURE.md`. Key rules that affect everyday code:

- **Money** is integer paise (`number` for safe ranges or `bigint`), with currency code. Never floats, never `toFixed` for maths. Format only at the UI edge.
- **Time**: store/transmit UTC ISO-8601; display in `Asia/Kolkata`; budget periods are calendar months in the user's time zone.
- **Domain logic** (money, budgets, daily limit, categorisation, import parsing) is pure TypeScript with no React or I/O, so it is testable and shareable (future `packages/core`).
- **Screens import UI from the Arth design system** (future `src/ui/`), never directly from a third-party UI library.
- Feature-first folders: `src/features/<feature>/{screens,components,hooks,api,model}` — `model/` holds pure functions that derive view data (no React).

## TypeScript

- `strict` stays on. No `any` (use `unknown` + narrowing); no non-null `!` without a comment explaining why it's safe; no `@ts-ignore` (use `@ts-expect-error` with a reason, only if unavoidable).
- Validate all external data (files, API responses, storage) at the boundary; trust types only after validation.
- Prefer discriminated unions and explicit return types on exported functions. Named exports, except where a framework requires default.
- Comments explain *why*, not *what*. Match the density of surrounding code.

## React Native

- Function components and hooks only. Keep components presentational; put logic in hooks or domain functions.
- Every screen keeps content inside the left/right safe-area insets: use `<Screen>` (`src/ui`), or apply `useSafeAreaInsets()` yourself when a screen can't (e.g. a `SectionList`). The foldable iPhone Duo simulator has a cutout on the right edge that catches this.
- Styles via `StyleSheet.create` and design tokens — no hard-coded colours/spacing in screens once tokens exist.
- Every interactive element has an `accessibilityLabel`/role; support dynamic type and dark mode.
- Long lists use a virtualised list; avoid inline functions/objects in hot list items. Use the `react-native-best-practices` skill for performance work.
- Sensitive data: tokens only in Keychain/Keystore; never in AsyncStorage, logs or crash reports; sensitive screens hidden in app switcher.
- Native changes (`android/`, `ios/`) must be built and run on that platform before claiming done; say which platforms were verified.

## Testing

- Tests ship in the same PR as the behaviour. Jest for unit/component tests; test files live in `__tests__/` beside the code.
- Domain logic gets thorough unit tests including edge cases: month boundaries, leap years, ₹0 and negative amounts, refunds, duplicates, time zones.
- Test behaviour, not implementation. No snapshot-only tests for logic.
- Fixtures are synthetic and obviously fake (e.g. "Test Merchant", account `XXXX0000`).
- Don't weaken, skip or delete a failing test to get green — report it.

## Security

Follow `docs/SECURITY_BASELINE.md`. In every change, check:

- Could one user ever see another user's data? (Authorise by verified identity, never by request input.)
- Is all new input validated (forms, files, API fields)?
- Do logs/errors/analytics contain PII, financial data or tokens? They must not.
- Does this add a secret, permission, network call or third-party data flow? Call it out in the PR.

Flag anything security-relevant explicitly to the owner, even if not asked.

## Dependencies

Before proposing any new package, present: purpose, why existing code/platform can't do it, licence, maintenance (last release, open issues, maintainers), React Native 0.88 / New Architecture compatibility, native code or permissions added, size, and at least one alternative (including "write it ourselves"). Wait for approval. Prefer free, open-source, well-maintained packages; pin via the lockfile; one dependency per PR where practical.

## Documentation

- Update the relevant `docs/` file in the same PR when architecture or behaviour changes. Update this file when a rule or command changes.
- Approved significant decisions become an ADR in `docs/adr/NNNN-title.md` (Context · Decision · Alternatives · Consequences · Status). Don't edit accepted ADRs; supersede them.

## Working style (mentor mode)

- Before non-trivial work: restate the goal, list the plan and any decisions needed, then wait for approval.
- Explain unfamiliar concepts in plain language, briefly. After a change, summarise what changed, why, how it was verified and what's left.
- For significant decisions use the teaching shape: **the crux** (2–3 lines) · **why it matters** for Arth · **future connection** · technical details only when needed. Never drop a risk to stay short. "I don't understand" means stop and explain before continuing (`/explain`).
- Read the owner's intent, not just their words. Urgency ("I need to finish", "I need to go home") means reaching a safe stopping point quickly (`/handover`), never skipping validation. Challenge wrong assumptions respectfully; don't flatter.
- Report outcomes faithfully: failing tests, skipped steps and unverified platforms are stated plainly.

## Facts, sources and project memory

- Separate **verified facts** (code, tests, primary sources with dates) from **assumptions**. Say which is which.
- No regulatory, legal or store-policy claim without a primary source recorded in `docs/research/` (`/research`). Never invent an obligation or assume one away; mark legal interpretation `needs-lawyer`.
- Never present an estimate or calculation as a verified bank figure, or AI output as fact (`docs/FINANCIAL_DOMAIN.md` §6). Changes to money logic get the `financial-reviewer` agent.
- **Project memory lives in the repo**, not in Claude's local memory: decisions in ADRs or `docs/STATUS.md` §3, state and handover in `docs/STATUS.md`. Session start: read `STATUS.md` and check it against git. Session end: `/handover`.

## Specialist agents and skills

**Vendored skills** live in `.claude/skills/`. See its README for sources, licences and what was changed. Use the matching skill for the task at hand:

| Task | Skill |
|---|---|
| Any animation, gesture, swipe, sheet, SVG icon/chart, or UI-thread/worklet work | `swm-react-native` (how) + `emil-animate-expo` (whether it should animate, and how it should feel) |
| A new or changed screen/component before calling it done | `emil-break-ui` (worst-case data: ₹ crores, long names, empty, 1 item, Hindi) + `a11y-mobile-accessibility` (labels, roles, touch targets) |
| React Native performance (lists, re-renders, startup) | `react-native-best-practices` (Callstack, already available) |
| Chart colours/layout | `dataviz` (built-in) |

Skills never override this file. A skill suggesting a new library still needs the dependency review and owner approval.

**Project skills** (written for Arth, also in `.claude/skills/`): `/explain` (mentor mode), `/adr` (options → decision record), `/dep-review` (before any dependency change), `/research` (regulatory, store-policy and product evidence), `/handover` (session start and end).

**Review agents** (`.claude/agents/`, read-only: no edit or shell tools): `financial-reviewer` (money, dates, balances, wording) and `security-reviewer` (`SECURITY_BASELINE.md`). Run the relevant one before opening a PR that touches its area; general bugs use the built-in `/code-review`. The owner decides on findings.

**Enforcement:** `.claude/settings.json` and hooks that enforce the non-negotiable rules mechanically. Their status is in `docs/AI_ENGINEERING.md` §5.

**Still planned** when first needed (see `docs/AI_ENGINEERING.md`): `/new-feature`, `/synthetic-data`, `test-writer`.

Use read-only agents (e.g. Explore) for broad searches. Use editing agents only for independent tasks, each in its own worktree.
