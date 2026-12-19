#!/bin/sh
# Entry point for the Bash PreToolUse guard (see guard-bash.js).
#
# Why a shell wrapper: Claude Code runs hooks with the environment it was
# started from. From a terminal, Node (via nvm) is on PATH; from the desktop
# app or a remote session it may not be. If `node` simply failed to start,
# Claude Code would treat that as a non-blocking error and the guard would
# switch off silently. So this script:
#   1. finds Node on PATH or in common install locations, and runs the guard;
#   2. treats any unexpected guard result as a block (fail closed);
#   3. without Node, still blocks anything that looks like `git push` or a PR
#      merge, using a deliberately over-cautious text match.
# Exit code 2 = block (stderr is shown to Claude); 0 = no objection.

input=$(cat)
here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)

find_node() {
  if command -v node >/dev/null 2>&1; then
    command -v node
    return 0
  fi
  for candidate in \
    "${NVM_BIN:-/nonexistent}/node" \
    "$HOME"/.nvm/versions/node/*/bin/node \
    "$HOME/.volta/bin/node" \
    /opt/homebrew/bin/node \
    /usr/local/bin/node \
    /usr/bin/node; do
    if [ -x "$candidate" ]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  return 1
}

# ARTH_GUARD_NO_NODE=1 forces fallback mode (used by tests). It can only make
# the guard stricter, never turn it off.
if [ "${ARTH_GUARD_NO_NODE:-}" != 1 ] && node_bin=$(find_node); then
  printf '%s' "$input" | "$node_bin" "$here/guard-bash.js"
  status=$?
  if [ "$status" -eq 0 ] || [ "$status" -eq 2 ]; then
    exit "$status"
  fi
  echo "Blocked by .claude/hooks/guard-bash.sh: the guard exited with status $status, so the command was blocked to be safe." >&2
  exit 2
fi

# No Node: fall back to a crude check on the raw hook input. It over-blocks on
# purpose (any git push, any PR merge) so the protected actions stay blocked.
if printf '%s' "$input" | grep -Eq 'git[^"]*[[:space:]]push|gh[^"]*[[:space:]]pr[[:space:]]+merge|/pulls/[0-9]+/merge'; then
  echo "Blocked by .claude/hooks/guard-bash.sh: Node was not found, so the guard is in fallback mode and blocks every git push and PR merge. Put Node on PATH (version in .nvmrc) to restore the precise check." >&2
  exit 2
fi
exit 0
