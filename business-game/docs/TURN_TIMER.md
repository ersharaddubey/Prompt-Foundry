# Turn decision timer (30s)

## Rules (confirmed)
1. After dice roll + land, a **30 second** decide window starts (`state.turnDeadline`).
2. Unowned property/transport/utility → client auto-focuses tile, shows **Buy + Pass**.
3. **Buy** → purchase then auto end-turn.
4. **Pass** → auto end-turn.
5. Timer hits 0 → auto end-turn (server sweep + client).

## Engine API additions
- `TURN_DECISION_SECONDS = 30`
- `passPurchase(s, userId)`
- `enforceTurnDeadline(s)`
- `buy` calls `finishTurn` after purchase
- `roll` sets `turnDeadline` and optional `pendingPurchaseTileId`

## Routes
- `POST /api/game/:id/pass-purchase`
- Purchase / pass / end-turn all advance and run AI

## Client
- Countdown UI from `turnDeadline`
- Auto-select landed buyable tile
- Buy + Pass; timeout calls pass-purchase or end-turn

## Deploy note
`scripts/fetch-client.sh` pulls from City-Empire at build. Port the same changes there when that repo is available so sync does not wipe this feature.
