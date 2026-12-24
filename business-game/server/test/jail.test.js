import test from "node:test";
import assert from "node:assert/strict";
import { newGameState, roll, settleDebt, finishTurn, enforceTurnDeadline, JAIL_FINE } from "../src/game/engine.js";

const landOn = (type) => {
  const s = newGameState("india", [{ userId: "a" }, { userId: "b" }]);
  s.players[0].position = s.tiles.findIndex(t => t.type === type) - 3;
  roll(s, "a", [1, 2]);
  return s;
};

test("jail and tax wait for Pay now, then the turn passes", () => {
  for (const type of ["goToJail", "tax"]) {
    const s = landOn(type);
    const due = s.players[0].pendingDebt.amount;
    if (type === "goToJail") assert.equal(due, JAIL_FINE);
    assert.equal(s.players[0].cash, 15000);
    assert.throws(() => finishTurn(s, "a"));
    settleDebt(s, "a");
    assert.equal(s.players[0].cash, 15000 - due);
    assert.equal(s.turnIndex, 1);
  }
});

test("when time runs out an affordable payment is made", () => {
  const s = landOn("goToJail");
  s.turnDeadline = new Date(Date.now() - 1000).toISOString();
  assert.equal(enforceTurnDeadline(s), true);
  assert.equal(s.players[0].cash, 15000 - JAIL_FINE);
  assert.equal(s.turnIndex, 1);
});
