# Business game client

All game client source lives in this repo under `business-game/client/src/`.

At build time, `scripts/fetch-client.sh` assembles the full client from
`client/src/.parts/client_bundle_*.b64` (base64 of a tar.gz of App.jsx,
board.css, style.css, main.jsx) if the current App.jsx still looks like a stub.

There is no dependency on an external City-Empire repository.

Server code lives under `business-game/server/` (auth, turn timer, multiplayer).
