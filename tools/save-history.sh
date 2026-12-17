#!/usr/bin/env bash
# Adds one reading to the history branch, checked out in $1, and pushes it.
# The branch is kept as a single commit, so the repository does not grow with every reading.
set -euo pipefail
dir=$(cd "$1" && pwd)
size() { find "$dir" -name '*.ndjson' -type f -exec cat {} + 2>/dev/null | wc -c | tr -d ' '; }
before=$(size)
mkdir -p "$dir/history"
DATA_DIR="$dir" node "$(dirname "$0")/record-once.mjs"
after=$(size)
# The old commit is replaced, so never push less than there was.
if [ "$after" -le "$before" ]; then echo "Nothing new to save ($before -> $after bytes)"; exit 1; fi
cd "$dir"
# Vercel publishes every branch it is told nothing about, and this one changes 96 times a day.
echo '{ "git": { "deploymentEnabled": false } }' > vercel.json
git add history vercel.json
if git rev-parse -q --verify HEAD >/dev/null; then git commit -q --amend -m 'Saved readings'; else git commit -q -m 'Saved readings'; fi
git push -q --force origin HEAD:history
echo "Saved: $before -> $after bytes"
