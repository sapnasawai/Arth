# Arth — AI Engineering

> Status: **Draft for approval** · Last updated: 2026-12-19

How Claude Code is used to build Arth: AI does repetitive work; you own the decisions and understand the result.

## 1. Division of responsibility

| You (engineer/owner) | Claude (assistant) |
|---|---|
| Approve architecture, dependencies, data model, security choices | Propose options with trade-offs; write ADR drafts |
| Review and merge every PR | Write code, tests, docs, migrations, CI config |
| Approve production deploys and store releases | Run lint/tests/builds locally; prepare release notes |
| Explain each feature back (learning check) | Explain concepts in plain language; quiz you on request |
| Handle real credentials and production access | Never touches them |

### Where project knowledge lives
| Kind of knowledge | Where |
|---|---|
| Rules and conventions | `CLAUDE.md` |
| Current state, pending owner decisions, known issues, last handover | `docs/STATUS.md` |
| Significant decisions (problem, options, reasoning, risks, consequences, references) | `docs/adr/` |
| Domain rules and correctness gaps | `docs/FINANCIAL_DOMAIN.md` |
| External evidence with sources and dates | `docs/research/` |
| Learning | `docs/learning/` |

Claude's machine-local auto-memory is only a cache for personal working preferences and machine quirks. Anything the project depends on goes in the repo, where it's reviewed, versioned and survives a new laptop or a new tool.

## 2. Building blocks

### `CLAUDE.md` (project memory)
Checked into the repo root. Claude reads it at the start of every session. Contains:
- What Arth is, the tech stack and repo layout.
- Commands (`npm test`, `npm run lint`, how to run the app/API).
- Conventions: paise integers for money, Conventional Commits, folder structure, test locations.
- Hard rules: synthetic data only; no direct push to `main`; no new dependency without the review checklist; update docs with behaviour changes.

Kept short (< 200 lines) and updated in the same PR that changes a convention.

### `.claude/settings.json` (permissions — enforced by the tool, not by trust)
- **Allow** without prompting: read-only commands, lint, type check, tests.
- **Ask**: `npm install`, `git commit`, `git push` (to feature branches), `cdk deploy` to dev.
- **Deny**: reading `.env*`, `*.keystore`, `*.p12`, `*.mobileprovision`, `~/.aws/**`; `git push --force`; pushing to `main`; any `prod` deploy command.

### Hooks (automatic actions at lifecycle events)
| Hook | Trigger | Action |
|---|---|---|
| Guard dangerous commands | Before any Bash command | Block `git push … main`, `--force`, `rm -rf` outside the repo, prod deploys |
| Guard secrets | Before any file read/write | Block access to secret files; block writing strings that look like keys/card numbers |
| Format | After a file edit | Run Prettier/ESLint `--fix` on the changed file |
| Verify | When Claude finishes a task | Run type check + affected tests and report failures, so "done" means tested |

Hooks are small scripts in `.claude/hooks/`, reviewed like any other code.

### Skills (reusable, project-specific procedures, `.claude/skills/`)
| Skill | What it does | Status |
|---|---|---|
| `/explain` | Mentor mode: crux · why it matters · future connection · details, then check-questions | ✅ 2026-12-19 |
| `/adr` | Frames options and trade-offs, then drafts the ADR once the owner decides. Also covers architecture review. | ✅ 2026-12-19 |
| `/dep-review <pkg>` | The dependency checklist (licence, maintenance, New Arch, permissions, data flows, alternatives) before any install | ✅ 2026-12-19 |
| `/research` | Regulatory (India), store-policy and product/competitor research to the evidence standard in `docs/research/` | ✅ 2026-12-19 |
| `/handover` | Session start (recover context) and session end (safe stop, update `docs/STATUS.md`) | ✅ 2026-12-19 |
| `/new-feature` | Scaffolds a feature folder, test file and doc stub | Planned, when the next new feature folder is needed |
| `/synthetic-data` | Realistic fake Indian transactions for tests | Planned, with CSV import or capture parsing |
| `/threat-model` | STRIDE walkthrough for a feature | Folded into the `security-reviewer` agent |

The vendored UI, animation and accessibility skills are listed in `.claude/skills/README.md`.

### Subagents (specialised reviewers, `.claude/agents/`)
- **financial-reviewer** ✅: money representation, rounding, kinds, balances, time boundaries, edge-case tests, and provenance wording (`docs/FINANCIAL_DOMAIN.md`).
- **security-reviewer** ✅: the `SECURITY_BASELINE.md` checklist against a change (storage, untrusted input, permissions, data flows, payments boundary, supply chain).
- **code-reviewer**: not created. The built-in `/code-review` already covers general correctness. Revisit if it misses Arth-specific issues.
- **test-writer**: planned, when test-writing becomes a bottleneck.

Agents are read-only: their `tools` list has no Edit, Write or Bash, so they can only read and report. They don't merge or deploy.

### GitHub automation (later, optional)
- Claude review on PRs via GitHub Action — costs API usage; evaluate after Phase 4.
- Dependabot PRs summarised by Claude.

## 3. Standard working loop

```
1. You describe the goal            ──▶  Claude asks/clarifies, proposes plan + alternatives
2. You approve the plan             ──▶  Claude creates branch, implements in small steps with tests
3. Claude runs lint/types/tests     ──▶  Hooks enforce this
4. Claude explains the change       ──▶  You ask questions until you could re-implement it
5. Claude opens PR (after you OK)   ──▶  CI + review agents run
6. You review and merge             ──▶  Dev deploy is automatic; prod only with your approval
```

## 4. Guardrails against AI failure modes

| Failure mode | Guardrail |
|---|---|
| Plausible but wrong code | Tests written with the feature; you review; Verify hook |
| Silent dependency sprawl | `/dep-review` required; `npm install` needs approval |
| Hallucinated APIs/versions | Check official docs; pin versions; CI build must pass |
| Leaking secrets/data | Deny rules + secret-guard hook + synthetic-data-only policy |
| Over-large changes you can't review | PR size target < 400 lines; one concern per PR |
| Learning bypass | "Explain back" step in Definition of Done |

## 5. Enforcement: what's set up (2026-12-19)

`.claude/settings.json`:
- **Read deny rules** for secret files (keystores, `.env*`, signing material, cloud and SSH credentials). A Read deny also blocks Edit and Write on the same paths.
- **One `PreToolUse` guard hook** that blocks pushing to `main`/`master`, force-pushing or deleting remote branches, and merging PRs. Tests are in `.claude/hooks/__tests__/`.
  - `guard-bash.sh` is the entry point. It finds Node even when nvm isn't on PATH (as in the desktop app), then runs the precise check in `guard-bash.js`.
  - It **fails closed**: unreadable input or a crashing guard blocks the command.
  - With no Node at all, a cautious fallback blocks every `git push` and PR merge. A hook that simply failed to start would otherwise switch off silently.

Not done yet, and why:
- **Format hook:** CI already enforces Prettier.
- **"Verify" Stop hook:** running the full suite after every reply would be slow and noisy. The Definition of Done covers it.
- **Hooks that scan writes for secrets:** gitleaks in CI is the better control and is still planned (`ENGINEERING_WORKFLOW.md` §5).

Hooks and deny rules are guardrails against mistakes, not security boundaries. They match the command text, so a command written in an unusual form (inside a script file, say) can get past them, and Read deny rules don't stop a shell command from reading a file. GitHub branch protection and CI remain the real controls. Personal overrides go in `.claude/settings.local.json`, which is git-ignored.
