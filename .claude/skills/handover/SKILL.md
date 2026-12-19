---
name: handover
description: Ends an Arth working session safely - brings work to a safe stopping point, updates docs/STATUS.md, and gives the owner a short handover. Use when the owner says they need to stop, go home, or asks for a handover or summary of the session, and at the end of any substantial session. Also use at the start of a session when the owner says "I forgot what we did".
---

# Session handover

## If the owner is starting a session ("what were we doing?")

Read `docs/STATUS.md`, then `git status`, `git worktree list`, `gh pr list`, and the recent `git log` on `origin/main`. Report back, in a few lines: where things are, what's waiting on them, and the suggested next step. Point out anything in STATUS.md that the repo contradicts.

## If the session is ending

1. **Reach a safe stopping point.** Don't rush. Urgency is never a reason to skip checks.
   - Work in progress: run typecheck, lint, format check and tests. Report the real results.
   - Never leave a half-applied migration, a failing build on a pushed branch, or uncommitted work without saying so.
   - Don't commit or push unless the owner says to. If they want to keep work, offer a WIP commit on the feature branch (never `main`).
2. **Update `docs/STATUS.md`:**
   - §1–§2: what changed and what's now waiting on the owner.
   - §5: any new known issue.
   - §6: the next steps.
   - §7: replace the handover with today's (date, branch, what was done, how it was verified, what's unverified, what's open). Keep only the latest handover. Git history keeps the rest.
   - Record decisions in an ADR (`/adr`) or STATUS §3, not just in chat.
3. **Tell the owner**, briefly:
   - Done and verified (on which platforms).
   - Not done, or unverified.
   - Uncommitted or unpushed work, with its branch or worktree.
   - What they need to decide.
   - The first thing to do next session.
4. Suggest a learning-journal line if something new was learned (`docs/learning/journal.md`).
