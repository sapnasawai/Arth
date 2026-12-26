# Arth — Task board

> The coordinator updates this file as tasks start, open PRs and finish. Each task is one branch, one worktree and one PR. "Owner" means Sapna has to act. Last updated: 2026-12-27.

## Waiting on the owner

| PR            | What                                             | Action                                                                         |
| ------------- | ------------------------------------------------ | ------------------------------------------------------------------------------ |
| #25           | Capture consent, review list, Settings tab       | Merge                                                                          |
| #26           | Budgets                                          | Merge                                                                          |
| #28           | Accounts                                         | Merge                                                                          |
| #29           | Monthly summary and insights                     | Merge                                                                          |
| #27, #30, #31 | Bills, export/delete, app lock (drafts, stacked) | The coordinator rebases them after their parents merge. Then the owner merges. |

## Frontend completion (built on `integration/frontend`)

`integration/frontend` = main + #25–#31 merged together. New PRs target it as drafts. Once #25–#31 are on `main`, they're rebased onto `main` and marked ready.

| ID    | Task                                                                                 | Branch                | Worktree          | Risk                        | Status             |
| ----- | ------------------------------------------------------------------------------------ | --------------------- | ----------------- | --------------------------- | ------------------ |
| T1+T3 | Log income; filter transactions                                                      | `feat/income-filters` | `Arth-income`     | High (core)                 | In progress        |
| T2    | Category rules learned from corrections (migration 5)                                | `feat/category-rules` | `Arth-rules`      | High (migration)            | In progress        |
| T4    | Analytics: category, daily and 6-month charts, no new dependency                     | `feat/analytics`      | `Arth-analytics`  | Low/High (depends on files) | In progress        |
| T5+T6 | Theme setting, Settings layout, Android heading fix, `FLAG_SECURE` in release builds | `feat/settings-prefs` | `Arth-settings`   | High (native, App.tsx)      | In progress        |
| A1    | `main` requires CI (admins included), auto-delete merged branches                    | repo settings         | —                 | —                           | ✅ Done 2026-12-27 |
| A2–A4 | Android build and secret scan in CI; risk gate; controlled auto-merge                | `infra/ci-automation` | `Arth-automation` | High (.github)              | PR open            |

## Blocked or deferred

| ID  | Task                                | Why                                                                                  |
| --- | ----------------------------------- | ------------------------------------------------------------------------------------ |
| T7  | Transfers between own accounts (F1) | Money-logic change: needs the owner's go-ahead on the design                         |
| —   | Charts with `react-native-svg`      | Needs a dependency review. The View-based charts in T4 avoid the dependency for now. |
| —   | App lock on a real iPhone           | Needs the owner's phone                                                              |
| A3  | Claude review in GitHub Actions     | Needs an Anthropic API key (cost). Local reviewers are used meanwhile.               |
| —   | CSV import                          | Deferred by the owner (2026-12-19)                                                   |

## After merge (coordinator)

1. Add **Android build**, **Secret scan** and **Risk gate** to `main`'s required checks.
2. Turn on "Allow auto-merge" in repo settings and create the `auto-merge` label. The owner creates `owner-approved` (the guard hook stops Claude from touching it).
3. Rebase #27, #30 and #31, then the T-branches, onto `main`, and retarget them.
