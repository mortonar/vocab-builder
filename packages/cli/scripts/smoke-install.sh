#!/usr/bin/env bash
# Installs a packed CLI tarball into a throwaway prefix, offline (so it must carry
# everything it needs), and runs a few commands against a throwaway word list.
# Usage: packages/cli/scripts/smoke-install.sh path/to/vocab-builder-cli-x.y.z.tgz
set -euo pipefail
tarball=$(realpath "$1")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

npm install -g --prefix "$work/prefix" "$tarball" --offline --no-audit --no-fund --loglevel=error
vocab="$work/prefix/bin/vocab"
export VOCAB_DATA="$work/words.json" NO_COLOR=1

"$vocab" --version
"$vocab" add apt -d "Fitting."
"$vocab" add laconic -d "Using few words."
"$vocab" list | grep -q '^2 words$'
"$vocab" __complete -- add lacon | grep -qx laconic
"$vocab" export "$work/backup.json"
VOCAB_DATA="$work/restored.json" "$vocab" import "$work/backup.json" | grep -q 'Imported 2 new words'
echo "Smoke test passed: $(basename "$tarball")"
