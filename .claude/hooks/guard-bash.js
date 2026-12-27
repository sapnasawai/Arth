#!/usr/bin/env node
/**
 * PreToolUse hook for Bash: blocks the git/GitHub actions CLAUDE.md forbids
 * (push to main, force-push, merging PRs). Exit code 2 tells Claude Code to
 * deny the call and show stderr to Claude as the reason.
 *
 * Run through guard-bash.sh, which finds Node and fails closed without it.
 *
 * This is a guardrail against mistakes, not a security boundary: a command
 * written in an unusual form (e.g. inside a script file) can slip past it.
 * Branch protection on GitHub is the real control for `main`.
 */
'use strict';

const { execFileSync } = require('node:child_process');

const PROTECTED = ['main', 'master'];

/** Splits a shell line into rough command segments on ; && || | and newlines. */
function segments(command) {
  return command
    .split(/&&|\|\||[;|\n]/)
    .map(part => part.trim())
    .filter(Boolean);
}

function targetsProtectedBranch(args) {
  return args.some(arg => {
    // A refspec like `HEAD:main`, `feature:refs/heads/main` or `:main` pushes to its right side.
    const dest = arg.includes(':') ? arg.slice(arg.lastIndexOf(':') + 1) : arg;
    const name = dest.replace(/^refs\/heads\//, '');
    return PROTECTED.includes(name);
  });
}

/**
 * Index of git's subcommand (e.g. `push`), skipping global options such as
 * `-C <dir>`, so words inside a commit message are never mistaken for it.
 */
function gitSubcommandIndex(words) {
  const gitAt = words.indexOf('git');
  if (gitAt === -1) {
    return -1;
  }
  for (let i = gitAt + 1; i < words.length; i++) {
    if (words[i] === '-C' || words[i] === '-c') {
      i++; // skip the option's value
    } else if (!words[i].startsWith('-')) {
      return i;
    }
  }
  return -1;
}

/**
 * Returns a reason string if the command must be blocked, otherwise null.
 * `currentBranch` is used for a bare `git push`, which pushes the current branch.
 */
function checkCommand(command, currentBranch) {
  for (const segment of segments(command)) {
    const words = segment.split(/\s+/);
    const pushAt = gitSubcommandIndex(words);

    if (pushAt !== -1 && words[pushAt] === 'push') {
      const args = words.slice(pushAt + 1);
      if (
        args.some(
          a =>
            a === '-f' ||
            a.startsWith('--force') ||
            a === '--mirror' ||
            a === '--delete' ||
            a === '-d' ||
            /^\+/.test(a),
        )
      ) {
        return 'Force-pushing, mirroring or deleting remote branches is not allowed (CLAUDE.md rule 1).';
      }
      if (targetsProtectedBranch(args.filter(a => !a.startsWith('-')))) {
        return 'Pushing to main/master is not allowed. Push a feature branch and open a PR (CLAUDE.md rule 1).';
      }
      const positional = args.filter(a => !a.startsWith('-'));
      if (positional.length <= 1 && PROTECTED.includes(currentBranch)) {
        return `You are on ${currentBranch}; a bare git push would push it. Create a feature branch first (CLAUDE.md rule 1).`;
      }
    }

    if (/\bgh\s+pr\s+merge\b/.test(segment)) {
      return 'Claude never merges PRs; the owner does (CLAUDE.md, Git and pull requests).';
    }
    if (/\bgh\s+api\b.*\/pulls\/\d+\/merge\b/.test(segment)) {
      return 'Claude never merges PRs; the owner does (CLAUDE.md, Git and pull requests).';
    }
    // `owner-approved` is the owner's sign-off that lets a high-risk PR pass
    // the Risk gate. Claude may read it (list/view) but never apply it.
    if (
      /\bgh\b/.test(segment) &&
      /owner-approved/.test(segment) &&
      !/\bgh\s+pr\s+(list|view|checks)\b/.test(segment)
    ) {
      return 'Only the owner applies the owner-approved label (CLAUDE.md, Git and pull requests).';
    }
  }
  return null;
}

function currentBranchOf(cwd) {
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

function block(reason) {
  process.stderr.write(`Blocked by .claude/hooks/guard-bash.js: ${reason}\n`);
  process.exit(2);
}

// Fails closed: anything unexpected blocks the command (exit 2) instead of
// letting it through, because a guard that errors silently is no guard.
function main() {
  let input = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    input += chunk;
  });
  process.stdin.on('end', () => {
    try {
      let payload;
      try {
        payload = JSON.parse(input);
      } catch {
        block('could not read the hook input, so the command was blocked.');
      }
      const command = payload?.tool_input?.command;
      if (typeof command !== 'string') {
        block('the hook input had no command, so it was blocked.');
      }
      const reason = checkCommand(command, currentBranchOf(payload.cwd));
      if (reason) {
        block(reason);
      }
    } catch (error) {
      block(`the guard failed (${String(error)}), so the command was blocked.`);
    }
  });
}

if (require.main === module) {
  main();
}

module.exports = { checkCommand };
