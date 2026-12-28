# Arth — Task board

> The coordinator updates this file as tasks start, open PRs and finish. Each task is one branch, one worktree and one PR. "Owner" means Sapna has to act. Last updated: 2026-12-29.

## Waiting on the owner

| PR     | What                                                                                    | Action                              |
| ------ | --------------------------------------------------------------------------------------- | ----------------------------------- |
| #46    | Accessibility and UI release pass (all screens)                                         | Review, add `owner-approved`, merge |
| (next) | Release assets: app icon, launch screens, no `INTERNET` in release, privacy/Play drafts | Review, add `owner-approved`, merge |
| (this) | STATUS and TASKS update                                                                 | Merge (docs only)                   |
| —      | Play release signing and the Play Console listing (`docs/release/PLAY_LISTING.md`)      | Owner only                          |
| —      | Privacy policy placeholders, hosting, legal review                                      | Owner only                          |
| —      | App lock, analytics and VoiceOver on a real iPhone                                      | Needs the owner's phone             |
| O14    | Notification format templates with fake values                                          | Owner                               |

## Done this wave (2026-12-28/29)

| PR  | What                                                                     |
| --- | ------------------------------------------------------------------------ |
| #43 | Pocket foundation: tokens, icons, Pocket arc, tab bar (ADR 0008)         |
| #45 | Pocket screens: grouped lists on Settings, Transactions, Budgets, Bills… |
| #44 | Pocket Home: today's pocket, month tiles, bills held back                |

## Blocked or deferred

| ID  | Task                            | Why                                                                    |
| --- | ------------------------------- | ---------------------------------------------------------------------- |
| —   | Charts with `react-native-svg`  | Possible now that react-native-svg is in. Not started.                 |
| A3  | Claude review in GitHub Actions | Needs an Anthropic API key (cost). Local reviewers are used meanwhile. |
| —   | CSV import                      | Deferred by the owner (2026-12-19)                                     |
