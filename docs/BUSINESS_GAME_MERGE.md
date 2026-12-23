# Business Game (City Empire) → Prompt-Foundry merge

## Goal
- Pure City Empire game source lives inside Prompt-Foundry monorepo.
- Mobile app: **Play as a Team (Squad / Team Hub)** → menu **Business Game**.
- Game opens in-app (WebView) for now.
- Game server stays separate until you mount it on the existing hosted appAdmin API.

## What was added (client)

| File | Purpose |
|------|---------|
| `app/src/constants/businessGame.js` | Client + API URLs (env override) |
| `app/src/screens/BusinessGameScreen.js` | Full-screen WebView for the game |
| `app/app/business-game.js` | Expo Router entry |
| `app/app/_layout.js` | Register `business-game` stack screen |
| `app/src/screens/TeamHubScreen.js` | “Business Game” card under Play as a Team |

## Source tree (game monorepo inside PF)

```
Prompt-Foundry/
  business-game/          ← from City-Empire
    client/               React + Vite
    server/               Express + MongoDB + Socket.IO
    docs/
    package.json
  app/                    Expo mobile app (already)
  appAdmin/               Existing hosted API (server merge target later)
```

```bash
# from Prompt-Foundry root
git clone --depth 1 https://github.com/ersharaddubey/City-Empire.git business-game
rm -rf business-game/.git
```

## Env (mobile)

```
EXPO_PUBLIC_BUSINESS_GAME_URL=https://city-empire-beta.vercel.app
EXPO_PUBLIC_BUSINESS_GAME_API_URL=https://<your-game-api>/api
```

## Later: mount game server on existing appAdmin host

1. Add `socket.io`, `zod`, `express-rate-limit` to appAdmin/server.
2. Copy game under `appAdmin/server/cityEmpire/` with namespaced models (`ce_users`, `ce_rooms`).
3. Mount routes at `/api/city-empire/*` and Socket.IO on the same HTTP server.
4. Point client `VITE_API_URL` / mobile `BUSINESS_GAME_API_URL` at that prefix.

See full notes in repo history / this doc for local game dev.
