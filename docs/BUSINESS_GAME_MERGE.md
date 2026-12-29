# Business Game (Prompt Foundry) → Prompt-Foundry merge

## Goal
- Pure Prompt Foundry game source lives inside Prompt-Foundry monorepo under `business-game/`.
- Mobile app: **Play as a Squad (Squad / Team Hub)** → menu **Business Game**.
- Game opens in-app (WebView) for now.
- Game server stays separate until mounted on the existing hosted appAdmin API.

## Mobile client (done)

| File | Purpose |
|------|---------|
| `app/src/constants/businessGame.js` | Client + API URLs (env override) |
| `app/src/screens/BusinessGameScreen.js` | Full-screen WebView for the game |
| `app/app/business-game.js` | Expo Router entry |
| `app/app/_layout.js` | Register `business-game` stack screen |
| `app/src/screens/TeamHubScreen.js` | **Business Game** card under Play as a Squad |

## Source tree (`business-game/`)

Most package/docs/models are in the monorepo. Complete any missing large sources from City-Empire:

```bash
# from Prompt-Foundry root
git clone --depth 1 https://github.com/ersharaddubey/City-Empire.git /tmp/City-Empire
mkdir -p business-game/client/src business-game/server/src business-game/server/test
cp /tmp/City-Empire/client/src/App.jsx business-game/client/src/
cp /tmp/City-Empire/client/src/*.css business-game/client/src/
cp -a /tmp/City-Empire/server/src/. business-game/server/src/
cp -a /tmp/City-Empire/server/test/. business-game/server/test/
git add business-game && git commit -m "chore(business-game): complete City-Empire source" && git push
```

## Env (mobile)

```
EXPO_PUBLIC_BUSINESS_GAME_URL=https://city-empire-beta.vercel.app
EXPO_PUBLIC_BUSINESS_GAME_API_URL=https://city-empire-beta.vercel.app/api
```

## Later: mount game server on appAdmin host

1. Add `socket.io`, `zod`, `express-rate-limit` to appAdmin/server.
2. Copy game under `appAdmin/server/cityEmpire/` with namespaced models (`ce_users`, `ce_rooms`).
3. Mount routes at `/api/city-empire/*` and Socket.IO on the same HTTP server.
4. Point client `VITE_API_URL` / mobile `BUSINESS_GAME_API_URL` at that prefix.
