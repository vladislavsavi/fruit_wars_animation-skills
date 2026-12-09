#!/usr/bin/env bash
# Links this repository as an Antigravity plugin into ~/.gemini/config/plugins/animation-skills
# and runs the one-time kit setup. Re-run it after a git pull to refresh dependencies.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST="${ANTIGRAVITY_PLUGINS_DIR:-$HOME/.gemini/config/plugins}"
LINK="$DEST/animation-skills"
mkdir -p "$DEST"
if [ -e "$LINK" ] && [ ! -L "$LINK" ]; then
  echo "skip: $LINK already exists and is not a symlink" >&2
  exit 1
fi
ln -sfn "$ROOT" "$LINK"
echo "linked Antigravity plugin: $LINK -> $ROOT"
bash "$ROOT/kit/setup.sh" "$@"
