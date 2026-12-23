#!/usr/bin/env bash
# Prefer in-repo sources. Optionally refresh client from City-Empire when available.
# Never fails the build if remote is unreachable (404/private/offline).
# Does NOT overwrite server game code — timer + routes live in this repo.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CLIENT_SRC="$ROOT/client/src"
CE_CLIENT="https://raw.githubusercontent.com/ersharaddubey/City-Empire/main/client/src"

mkdir -p "$CLIENT_SRC"

fetch_one() {
  local url="$1" dest="$2" label="$3"
  if curl -fsSL --connect-timeout 8 --max-time 20 "$url" -o "${dest}.tmp" 2>/dev/null; then
    mv "${dest}.tmp" "$dest"
    echo "  synced $label"
    return 0
  fi
  rm -f "${dest}.tmp"
  if [[ -f "$dest" && -s "$dest" ]]; then
    echo "  keep local $label (remote unavailable)"
    return 0
  fi
  echo "  missing $label and remote unavailable"
  return 1
}

echo "==> Client source (City-Empire optional)..."
ok=0
for f in App.jsx style.css board.css main.jsx; do
  if fetch_one "$CE_CLIENT/$f" "$CLIENT_SRC/$f" "client/src/$f"; then
    ok=$((ok + 1))
  fi
done

# Placeholder App.jsx is not playable — require a real client file.
if ! grep -q "export default function App" "$CLIENT_SRC/App.jsx" 2>/dev/null; then
  echo "ERROR: client/src/App.jsx is missing a valid App component."
  exit 1
fi
if grep -q "Building client" "$CLIENT_SRC/App.jsx" 2>/dev/null; then
  echo "ERROR: client/src/App.jsx is still the placeholder. Commit the real client or restore City-Empire access."
  exit 1
fi

echo "==> Client ready ($ok/4 files present). Server sources kept from repo (not overwritten)."
exit 0
