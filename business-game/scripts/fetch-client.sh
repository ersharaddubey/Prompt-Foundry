#!/usr/bin/env bash
# Sync full City-Empire client + server game code at build time (Render).
# Keeps our merged server/src/index.js (serves client/dist + API).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CLIENT_SRC="$ROOT/client/src"
SERVER_SRC="$ROOT/server/src"
CE_CLIENT="https://raw.githubusercontent.com/ersharaddubey/City-Empire/main/client/src"
CE_SERVER="https://raw.githubusercontent.com/ersharaddubey/City-Empire/main/server/src"

mkdir -p "$CLIENT_SRC" \
  "$SERVER_SRC/config" \
  "$SERVER_SRC/game" \
  "$SERVER_SRC/middleware" \
  "$SERVER_SRC/models" \
  "$SERVER_SRC/routes" \
  "$SERVER_SRC/services"

echo "==> Fetching client source..."
for f in App.jsx style.css board.css main.jsx; do
  curl -fsSL "$CE_CLIENT/$f" -o "$CLIENT_SRC/$f"
  echo "  client/src/$f"
done

echo "==> Fetching server source (preserve index.js merge)..."
# Do NOT overwrite index.js — it serves client/dist on Render
SERVER_FILES=(
  config/db.js
  game/ai.js
  game/boards.js
  game/cards.js
  game/engine.js
  middleware/auth.js
  models/Room.js
  models/User.js
  routes/auth.js
  routes/game.js
  routes/rooms.js
  services/roomService.js
)
for f in "${SERVER_FILES[@]}"; do
  curl -fsSL "$CE_SERVER/$f" -o "$SERVER_SRC/$f"
  echo "  server/src/$f"
done

echo "==> City-Empire source synced."
