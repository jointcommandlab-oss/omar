#!/usr/bin/env bash
# Lays this working tree out under <dir> exactly as the installer would on a server, with its own
# Node, and touches nothing else on the machine. What you set in the environment reaches the
# installer (MENU_FRONT=tunnel DOMAIN=menu.example.com, for one).
#
#   bash tests/suites/trial-install.sh /tmp/inst
set -euo pipefail
HERE="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="${1:?usage: trial-install.sh <dir>}"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
# The archive is given the shape GitHub gives it: one top folder, and the menu's own folder inside
# it where the installer expects one.
SUB="$(sed -n 's/^SUB="\(.*\)"$/\1/p' "$HERE/deploy/install.sh")"
PACK="$(mktemp -d)"
trap 'rm -rf "$PACK"' EXIT
IN="work${SUB:+/$SUB}"
mkdir -p "$(dirname "$PACK/$IN")"
ln -s "$HERE" "$PACK/$IN"
tar -czhf "$PACK/src.tgz" -C "$PACK" --exclude=node_modules --exclude=dist --exclude=dist-artifact --exclude=release --exclude=.git \
  "$IN/public" "$IN/deploy/site-bundle" "$IN/server"
MENU_NO_SYSTEM=1 MENU_ROOT="$OUT" MENU_SOURCE="file://$PACK/src.tgz" bash "$HERE/deploy/install.sh"
