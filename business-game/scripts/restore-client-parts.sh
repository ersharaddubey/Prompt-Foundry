#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PARTS="$ROOT/client/src/.parts"
decode() {
  local name="$1"
  local src="$PARTS/${name}.gz.b64"
  local out="$ROOT/client/src/${name}"
  if [[ -f "$src" ]]; then
    base64 -d < "$src" | gzip -d > "$out"
    echo "  restored $out ($(wc -c < "$out") bytes)"
  fi
}
if [[ -d "$PARTS" ]]; then
  echo "==> Restoring client sources from compressed parts..."
  decode App.jsx
  decode board.css
  decode style.css
fi
