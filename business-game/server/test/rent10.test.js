import test from "node:test";
import assert from "node:assert/strict";
import { newGameState, roll, settleDebt } from "../src/game/engine.js";

test("every visit to an owned tile pays 10% of its price to the owner", () => {
  const s = newGameState("india", [{ userId: "a" }, { userId: "b" }]);
  const [me, owner] = s.players;
  const tile = s.tiles[4];
  tile.ownerId = "b";
  for (let visit = 1; visit <= 2; visit++) {
    me.position = 1;
    me.hasRolled = false;
    s.turnIndex = 0;
    roll(s, "a", [1, 2]);
    settleDebt(s, "a");
    assert.equal(me.cash, 15000 - tile.price * 0.1 * visit);
    assert.equal(owner.cash, 15000 + tile.price * 0.1 * visit);
  }
});
