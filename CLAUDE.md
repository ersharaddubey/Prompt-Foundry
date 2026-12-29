# Project rules

## Layout
- `app/` Expo mobile app, `appAdmin/client` Vite admin, `appAdmin/server` Express + MongoDB API, `business-game/` City Empire.
- `app/src/game/gameHtml.js` is generated. Do not edit it by hand.

## Git
- Work on a branch and open a Pull Request. Never push to main. Merging to main deploys, so merge only when asked.

## Checks
- Server: `node --check` on changed files. Admin: `npm run build` and `npm run test:e2e`. Game: `npm test -w server` in `business-game/`.

## Security
- Never commit secrets, .env files or keystores.
- Do not return internal error details to API clients.
- Auth rate limits must stay fail-closed.

## Changes
- Keep scope small. Follow `DESIGN_SYSTEM.md` for UI. Do not hide dependency conflicts with `--force` or `--legacy-peer-deps`.
