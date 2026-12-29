#!/usr/bin/env bash
# Sync full City-Empire source into business-game/
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
git clone --depth 1 https://github.com/ersharaddubey/City-Empire.git "$TMP/ce"
echo "Dry run (changes under client/ and server/):"
rsync -ani --delete --exclude node_modules --exclude dist "$TMP/ce/client/" "$ROOT/business-game/client/"
rsync -ani --delete --exclude node_modules --exclude .env "$TMP/ce/server/" "$ROOT/business-game/server/"
read -r -p "Type yes to apply: " ok
[ "$ok" = "yes" ] || { echo "Cancelled."; exit 1; }
BACKUP="$(mktemp -d "${TMPDIR:-/tmp}/business-game-backup.XXXXXX")"
if [ -d "$ROOT/business-game" ]; then rsync -a --exclude node_modules "$ROOT/business-game/" "$BACKUP/"; fi
echo "Backup saved to $BACKUP"
mkdir -p "$ROOT/business-game/client/src" "$ROOT/business-game/server/src" "$ROOT/business-game/server/test"
rsync -a --delete --exclude node_modules --exclude dist \
  "$TMP/ce/client/" "$ROOT/business-game/client/"
rsync -a --delete --exclude node_modules --exclude .env \
  "$TMP/ce/server/" "$ROOT/business-game/server/"
rsync -a "$TMP/ce/docs/" "$ROOT/business-game/docs/" 2>/dev/null || true
cp "$TMP/ce/package.json" "$TMP/ce/README.md" "$TMP/ce/.gitignore" "$ROOT/business-game/" 2>/dev/null || true
echo "Synced City-Empire -> business-game/. Review and commit."
