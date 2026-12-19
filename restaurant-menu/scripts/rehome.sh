#!/usr/bin/env bash
# Points the installer at another GitHub repository in which the menu is the whole repository
# (its files at the top, not in a folder). Run once in that repository's checkout:
#
#   bash scripts/rehome.sh owner/name [branch]
#
# Then rebuild nothing: only deploy/install.sh, README.md and this note change. Commit and push.
set -euo pipefail
cd "$(dirname "$0")/.."
REPO="${1:?usage: rehome.sh owner/name [branch]}"
BRANCH="${2:-main}"
printf '%s' "$REPO" | grep -qE '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' || { echo "not a repository name: $REPO" >&2; exit 1; }
printf '%s' "$BRANCH" | grep -qE '^[A-Za-z0-9_./-]+$' || { echo "not a branch name: $BRANCH" >&2; exit 1; }
sed -i -E \
  -e "s|^REPO=\".*\"$|REPO=\"$REPO\"|" \
  -e "s|^BRANCH=\".*\"$|BRANCH=\"$BRANCH\"|" \
  -e 's|^SUB=".*"$|SUB=""|' \
  -e 's|^MOVED_TO=".*"$|MOVED_TO=""|' \
  deploy/install.sh
sed -i -E "s|https://raw\.githubusercontent\.com/[^ \`]*/deploy/install\.sh|https://raw.githubusercontent.com/$REPO/refs/heads/$BRANCH/deploy/install.sh|g" README.md
bash -n deploy/install.sh
grep -n '^REPO=\|^BRANCH=\|^SUB=\|^MOVED_TO=' deploy/install.sh
grep -o "https://raw\.githubusercontent\.com/[^ \`]*/deploy/install\.sh" README.md | sort -u
