# City Empire client source

Full game client lives under `business-game/client/src/`.

Compressed originals are stored in `client/src/.parts/*.gz.b64` and restored during `npm run build` via `scripts/restore-client-parts.sh` (called from `scripts/fetch-client.sh`).

Optional remote refresh from the old City-Empire repo is attempted when that repo is public; otherwise local restored files are kept.

Server code (including turn timer and auth) is maintained in this repo under `business-game/server/` and is not overwritten by the client fetch step.
