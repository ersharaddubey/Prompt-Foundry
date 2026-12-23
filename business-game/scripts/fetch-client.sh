#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CLIENT="$ROOT/client/src"
mkdir -p "$CLIENT"
BASE="https://raw.githubusercontent.com/ersharaddubey/City-Empire/main/client/src"
for f in App.jsx style.css board.css main.jsx; do
  echo "Fetching $f..."
  curl -fsSL "$BASE/$f" -o "$CLIENT/$f"
done
echo "Client source synced from City-Empire."
