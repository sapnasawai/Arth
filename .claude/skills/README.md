# Claude Code skills

## Project skills (written for Arth)

`explain`, `adr`, `dep-review`, `research` and `handover`. Each is a single `SKILL.md`: markdown only, with no scripts, no `allowed-tools` and no hooks. See `docs/AI_ENGINEERING.md` §2 for what each one does.

# Vendored Claude Code skills

These skills are **copied into the repo** rather than installed as plugins. That pins the exact reviewed version, puts every line through PR review, shares the skills with everyone working on Arth, and brings in no hooks, MCP servers or scripts. Claude loads them automatically when a task matches the skill's description.

Arth's `CLAUDE.md` always takes priority over these skills. In particular, a skill that suggests installing a library does **not** bypass the dependency review and owner approval.

| Skill | Use it for | Source (upstream commit) | Licence |
|---|---|---|---|
| `swm-react-native` | Animations (Reanimated 4), gestures (Gesture Handler 3), SVG icons and charts, worklets and threading | [software-mansion-labs/skills](https://github.com/software-mansion-labs/skills) `c8b363d` (2026-11-24), `skills/react-native-best-practices` | MIT (declared in the repo's plugin manifest; the repo has no LICENSE file) |
| `emil-animate-expo` | Deciding whether and how something should animate in React Native: thread, properties, spring vs timing, interruption | [emilkowalski/skills](https://github.com/emilkowalski/skills) `8191efe` (2026-12-10), `skills/animate-expo` | MIT (`LICENSE` included) |
| `emil-break-ui` | Stress-testing a screen with realistic worst-case data | same repo, `skills/break-ui` | MIT (`LICENSE` included) |
| `a11y-mobile-accessibility` | Accessibility review of React Native screens: labels, roles, touch targets, screen readers | [Community-Access/accessibility-agents](https://github.com/Community-Access/accessibility-agents) `a538edc` (2026-11-07), `skills/mobile-accessibility` | MIT (`LICENSE` included) |
| `a11y-kb-mobile-accessibility` | Reference data used by the review skill above | same repo, `skills/kb-mobile-accessibility` | MIT (`LICENSE` included) |

## Changes from upstream

Each change is also marked with an "Arth note" at the top of the skill.

- **All skills:** renamed with a source prefix (`swm-`, `emil-`, `a11y-`) so they can't clash with other skills, such as Callstack's `react-native-best-practices`, which is already available.
- **`swm-react-native`:**
  - Only the `animations`, `gestures`, `svg` and `multithreading` sub-skills are included, and the index table is trimmed to match. The description is narrowed to those topics.
  - Excluded: audio, rich text, on-device AI, JSI, and "worklets Bundle Mode". The Bundle Mode guide tells the agent to download patches with `curl … | git apply`, which we don't want in this repo.
- **`emil-animate-expo`:** a note that Arth is bare React Native. Libraries go through the dependency review instead of `npx expo install`, and `expo-haptics` is not installed.
- **`emil-break-ui`:** a note never to ship a demo-data toggle. Worst cases go in Jest or `__DEV__` fixtures and use synthetic data only.
- **`a11y-*`:**
  - Upstream marks these manual-only (`disable-model-invocation`). That's removed so Claude applies them to UI work.
  - Internal cross-references are renamed to match the new names.
  - A blank line before the frontmatter is removed.
  - The `agents/openai.yaml` files are not copied; they're for a different tool.

## Considered and left out

- **Emil's `gestures` and `review-animations`:** written for web CSS. They have no React Native content.
- **Expo's design skills:** they push Expo packages, which conflicts with our bare app.
- **Figma, Superdesign:** these need accounts, or send code to outside services.

## Review checklist used, and to repeat when updating

- No inline shell (`` !` ``), no `allowed-tools`, no hooks, no scripts. Markdown only.
- No instructions to download and run or apply remote content.
- Licence present or declared.
- Read the `SKILL.md` and skimmed the references for anything that conflicts with `CLAUDE.md`.

To update a skill: copy the new upstream version, repeat the checklist, re-apply the changes above, and update the commit in this table.
