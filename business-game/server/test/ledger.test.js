import test from "node:test";
import assert from "node:assert/strict";
import { settleDebt } from "../src/game/engine.js";

test("rent payment is written to the ledger", () => {
  const s = { players: [{ userId: "a", cash: 1000, pendingDebt: { amount: 200, to: "b", tileId: 1, reason: "rent" } }, { userId: "b", cash: 0 }], tiles: [{ id: 1, name: "Agra" }] };
  settleDebt(s, "a");
  assert.deepEqual(s.ledger, [{ n: 1, from: "a", to: "b", amount: 200, what: "Agra rent" }]);
});
