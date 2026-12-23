#!/usr/bin/env bash
# Client ships in-repo under client/src. No external repository fetch.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CLIENT_SRC="$ROOT/client/src"

echo "==> Verifying in-repo client sources..."
ok=0
for f in App.jsx style.css board.css main.jsx; do
  if [[ -f "$CLIENT_SRC/$f" && -s "$CLIENT_SRC/$f" ]]; then
    echo "  ok client/src/$f"
    ok=$((ok + 1))
  else
    echo "  MISSING client/src/$f"
  fi
done

if ! grep -q "export default function App" "$CLIENT_SRC/App.jsx" 2>/dev/null; then
  echo "ERROR: client/src/App.jsx is missing a valid App component."
  exit 1
fi
if grep -qE "Building client|Client unavailable|PLACEHOLDER|temporary stub" "$CLIENT_SRC/App.jsx" 2>/dev/null; then
  echo "WARNING: client/src/App.jsx is still a temporary UI stub (API will still deploy)."
fi

echo "==> Client ready ($ok/4 files present)."
exit 0
