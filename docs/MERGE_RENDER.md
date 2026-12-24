# Merge: app + business-game (Render)

Mobile app WebView loads Prompt Foundry. After this merge, **one Render web service** serves both the Vite client and the Express + Socket.IO API.

## What changed

| File | Change |
|------|--------|
| `business-game/server/src/index.js` | Serves `client/dist` + SPA fallback |
| `business-game/package.json` | `build` → client; `start` → server |
| `business-game/client/vite.config.js` | Production `base: '/'` |
| `business-game/client/.env.production` | `VITE_API_URL=/api` (same origin) |
| `business-game/server/.env.example` | Render-oriented vars |
| `app/src/constants/businessGame.js` | Default URLs → Render host |
| `render.yaml` | Blueprint for one service |
| root `package.json` | `game:build` / `game:start` helpers |

## 1. Copy files into the repo

Already applied on main.

If `business-game/client` is missing App.jsx / CSS, sync full game source first:

```bash
bash scripts/sync-business-game.sh
```

## 2. Render setup

1. [Render](https://dashboard.render.com) → **New Web Service** → connect `Prompt-Foundry`
2. Settings:
   - **Root Directory:** `business-game`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm run start`
   - **Health Check Path:** `/api/health`
3. Environment:
   - `MONGODB_URI` — MongoDB Atlas connection string
   - `JWT_SECRET` — long random string
   - `CLIENT_ORIGIN` — `https://YOUR-SERVICE.onrender.com` (after first deploy, update and redeploy)
   - `NODE_ENV` = `production`
   - `ROOM_TTL_DAYS` = `30` (optional)
4. Deploy. Note the URL, e.g. `https://city-empire-xxxx.onrender.com`

Or use Blueprint: push `render.yaml` and create from Blueprint (still set `MONGODB_URI` + `CLIENT_ORIGIN` manually).

## 3. Point the mobile app at Render

Update EAS env (or rebuild after defaults match your service):

```
EXPO_PUBLIC_BUSINESS_GAME_URL=https://YOUR-SERVICE.onrender.com
EXPO_PUBLIC_BUSINESS_GAME_API_URL=https://YOUR-SERVICE.onrender.com/api
```

Then rebuild the APK/AAB (`eas build`).

## 4. Local check

```bash
cd business-game
npm install
npm run build          # builds client → client/dist
# server/.env with MONGODB_URI + JWT_SECRET
npm run start          # API + static client on :5000
# open http://localhost:5000
```

## Notes

- Free Render spins down after idle; first request can take ~30–60s.
- Socket.IO needs sticky sessions if you scale to multiple instances (not needed on free single instance).
- `CLIENT_ORIGIN` must include the exact browser origin (your Render URL). WebView often sends no Origin or the Render URL — both are handled when origin is empty or matches.
- Do **not** fold `business-game` into `app/` as native code; the game stays a web client inside WebView.
