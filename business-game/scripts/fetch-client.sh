#!/usr/bin/env bash
# Client ships in-repo under client/src (assembled from .parts if needed).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CLIENT_SRC="$ROOT/client/src"
PARTS="$CLIENT_SRC/.parts"

assemble_from_parts() {
  if [[ ! -d "$PARTS" ]]; then
    return 1
  fi
  local b64file="$CLIENT_SRC/.client_bundle.b64"
  : > "$b64file"
  local i=0
  while true; do
    local part=$(printf "%s/client_bundle_%02d.b64" "$PARTS" "$i")
    if [[ ! -f "$part" ]]; then
      break
    fi
    tr -d '\n' < "$part" >> "$b64file"
    i=$((i + 1))
  done
  if [[ ! -s "$b64file" ]]; then
    rm -f "$b64file"
    return 1
  fi
  echo "==> Assembling client from $i base64 parts..."
  if ! base64 -d "$b64file" | tar -xzf - -C "$CLIENT_SRC"; then
    echo "ERROR: failed to decode/extract client bundle"
    rm -f "$b64file"
    return 1
  fi
  rm -f "$b64file"
  return 0
}

is_stub() {
  grep -qE "PLACEHOLDER|temporary stub|Game UI stub|pre-assemble stub|Assembling client|Client sources are assembled" "$CLIENT_SRC/App.jsx" 2>/dev/null
}

echo "==> Verifying in-repo client sources..."
if [[ ! -f "$CLIENT_SRC/App.jsx" ]] || ! grep -q "socket.io-client\|useMemo" "$CLIENT_SRC/App.jsx" 2>/dev/null || is_stub; then
  assemble_from_parts || {
    echo "ERROR: could not assemble client from .parts"
    exit 1
  }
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

if [[ "$ok" -ne 4 ]]; then
  echo "ERROR: expected 4 client source files, found $ok"
  exit 1
fi

if ! grep -q "export default function App" "$CLIENT_SRC/App.jsx" 2>/dev/null; then
  echo "ERROR: client/src/App.jsx is missing a valid App component."
  exit 1
fi
if is_stub; then
  echo "ERROR: client/src/App.jsx is still a stub after assemble."
  exit 1
fi
if ! grep -q "socket.io-client\|useMemo" "$CLIENT_SRC/App.jsx" 2>/dev/null; then
  echo "ERROR: client/src/App.jsx does not look like the full game client."
  exit 1
fi

echo "==> Client ready ($ok/4 files present)."
exit 0
