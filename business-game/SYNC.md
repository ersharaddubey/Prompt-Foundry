# Sync full game source

Mobile app already plays City Empire via WebView (`Play as a Team` → **Business Game**).

Most of `business-game/` is already in this repo. To pull the latest large sources from [City-Empire](https://github.com/ersharaddubey/City-Empire) (App.jsx, engine.js, CSS, tests):

```bash
bash scripts/sync-business-game.sh
git add business-game
git commit -m "chore(business-game): sync full City-Empire source"
git push
```
