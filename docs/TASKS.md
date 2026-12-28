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

`integration/frontend` = main + #25–#31 merged together. The new PRs form one **linear stack** of drafts, each targeting the one before it:

`integration/frontend` ← **#33** analytics ← **#34** income + filters ← **#35** category rules ← **#36** settings + polish

Once #25–#31 are on `main`, the coordinator retargets #33 to `main`. After that, merge in order: each merge deletes its branch, and GitHub retargets the next PR to `main` automatically.

| ID    | Task                                                                                                 | PR            | Risk                   | Status                                                                         |
| ----- | ---------------------------------------------------------------------------------------------------- | ------------- | ---------------------- | ------------------------------------------------------------------------------ |
| T4    | Analytics: category, daily and 6-month charts (no new dependency)                                    | #33           | High (core)            | ✅ Reviewed, fixed, Android verified                                           |
| T1+T3 | Log income; filter transactions                                                                      | #34           | High (core, data)      | ✅ Reviewed, fixed, Android + iOS verified                                     |
| T2    | Category rules learned from corrections (migration 5)                                                | #35           | High (migration)       | ✅ Reviewed, fixed, Android verified                                           |
| T5+T6 | Theme, hide-amounts preference, Settings layout, Android heading fix, `FLAG_SECURE` (release builds) | #36           | High (native, App.tsx) | ✅ Reviewed, fixed, Android + iOS verified (release `FLAG_SECURE` not yet run) |
| A1    | `main` requires CI (admins included), auto-delete merged branches                                    | repo settings | —                      | ✅ Done 2026-12-27                                                             |
| A2–A4 | Android build and secret scan in CI; risk gate; controlled auto-merge                                | #32           | High (.github)         | ✅ CI green                                                                    |

## Blocked or deferred

| ID  | Task                                | Why                                                                                  |
| --- | ----------------------------------- | ------------------------------------------------------------------------------------ |
| T7  | Transfers between own accounts (F1) | Money-logic change: needs the owner's go-ahead on the design                         |
| —   | Charts with `react-native-svg`      | react-native-svg is now installed (ADR 0008, icons + pocket arc). Moving charts from Views to SVG is still open. |
| —   | App lock on a real iPhone           | Needs the owner's phone                                                              |
| A3  | Claude review in GitHub Actions     | Needs an Anthropic API key (cost). Local reviewers are used meanwhile.               |
| —   | CSV import                          | Deferred by the owner (2026-12-19)                                                   |

## After merge (coordinator)

1. Add **Android build**, **Secret scan** and **Risk gate** to `main`'s required checks.
2. Turn on "Allow auto-merge" in repo settings and create the `auto-merge` label. The owner creates `owner-approved` (the guard hook stops Claude from touching it).
3. Rebase #27, #30 and #31, then the T-branches, onto `main`, and retarget them.
