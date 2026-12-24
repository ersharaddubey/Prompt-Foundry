#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CLIENT_SRC="$ROOT/client/src"
PARTS="$CLIENT_SRC/.parts"

assemble_from_parts() {
  if [[ ! -d "$PARTS" ]]; then return 1; fi
  local b64file="$CLIENT_SRC/.client_bundle.b64"
  : > "$b64file"
  local i=0
  while true; do
    local part=$(printf "%s/client_bundle_%02d.b64" "$PARTS" "$i")
    if [[ ! -f "$part" ]]; then break; fi
    tr -d '\n' < "$part" >> "$b64file"
    i=$((i + 1))
  done
  if [[ ! -s "$b64file" ]]; then rm -f "$b64file"; return 1; fi
  echo "==> Assembling client from $i base64 parts..."
  if ! base64 -d "$b64file" | tar -xzf - -C "$CLIENT_SRC"; then
    echo "ERROR: failed to decode/extract client bundle"
    rm -f "$b64file"; return 1
  fi
  rm -f "$b64file"
  return 0
}

is_full_client() {
  [[ -f "$CLIENT_SRC/App.jsx" && -f "$CLIENT_SRC/style.css" && -f "$CLIENT_SRC/board.css" ]] || return 1
  local css_size app_size
  css_size=$(wc -c < "$CLIENT_SRC/style.css" | tr -d ' ')
  app_size=$(wc -c < "$CLIENT_SRC/App.jsx" | tr -d ' ')
  [[ "$css_size" -gt 2000 ]] || return 1
  [[ "$app_size" -gt 15000 ]] || return 1
  grep -q "export default function App" "$CLIENT_SRC/App.jsx" 2>/dev/null || return 1
  grep -q "rules-strip\|socket.io-client\|useMemo" "$CLIENT_SRC/App.jsx" 2>/dev/null || return 1
  return 0
}

echo "==> Verifying in-repo client sources..."
if is_full_client; then
  echo "==> Using full in-repo client (skip .parts assemble)"
else
  assemble_from_parts || { echo "ERROR: could not assemble client from .parts"; exit 1; }
fi

ok=0
for f in App.jsx style.css board.css main.jsx; do
  if [[ -f "$CLIENT_SRC/$f" && -s "$CLIENT_SRC/$f" ]]; then
    echo "  ok client/src/$f ($(wc -c < "$CLIENT_SRC/$f") bytes)"
    ok=$((ok + 1))
  else
    echo "  MISSING client/src/$f"
  fi
done
if [[ "$ok" -ne 4 ]]; then echo "ERROR: expected 4 client source files, found $ok"; exit 1; fi
echo "==> Client ready ($ok/4 files present)."
exit 0
