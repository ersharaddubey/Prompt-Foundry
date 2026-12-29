# Business Game hosting

## App (APK)
- Entry: **Play as a Squad → Business Game**
- Runs **inside the APK** via React Native `WebView` (not Chrome / external browser)
- **Landscape** while the game screen is open; portrait restored on back
- Client URL default: `https://city-empire-beta.vercel.app`

## Why not `https://prompt-foundry-nine.vercel.app`?

That host is the Prompt Foundry **serverless** API on Vercel:
- REST for the main app works
- **No** long-lived Socket.IO / WebSocket process

Prompt Foundry needs:
- Express + **Socket.IO** (realtime rooms, chat, state)
- MongoDB
- A **always-on** Node process

Vercel serverless is a poor fit. Mounting the game API under the same Vercel project will not give reliable multiplayer.

## What is live today

| Piece | URL | Notes |
|-------|-----|--------|
| Game **web client** | https://city-empire-beta.vercel.app | Static Vite build on Vercel (OK) |
| Game **API + Socket.IO** | needs persistent host | `/api/health` on beta currently 404 — API not healthy on Vercel |
| Prompt Foundry API | https://prompt-foundry-nine.vercel.app/api | Main app only |

## Recommended: separate game server

Deploy `business-game/server` (or City-Empire `server/`) on **Render**, **Railway**, or a small VPS:

1. New Web Service from GitHub (`business-game/server` or City-Empire)
2. Env:
   - `MONGODB_URI`
   - `JWT_SECRET`
   - `CLIENT_ORIGIN=https://city-empire-beta.vercel.app,https://localhost`
   - `PORT` (platform sets this)
3. After deploy, set mobile env and rebuild APK:

```
EXPO_PUBLIC_BUSINESS_GAME_URL=https://city-empire-beta.vercel.app
EXPO_PUBLIC_BUSINESS_GAME_API_URL=https://YOUR-GAME-API.onrender.com/api
```

4. Point the **Vite client** production `VITE_API_URL` at the same game API and redeploy the client on Vercel.

## Full monorepo source

```bash
bash scripts/sync-business-game.sh
git add business-game && git commit -m "chore: full City-Empire sync" && git push
```

## Native (no WebView) later

True offline / fully native board is a separate Expo rewrite of the client. Current path is **in-APK WebView + landscape**, which matches "APK ke andar, browser nahi".
