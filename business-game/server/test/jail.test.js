import test from "node:test";
import assert from "node:assert/strict";
import { newGameState, roll, settleDebt, JAIL_FINE } from "../src/game/engine.js";

const setup = () => {
  const s = newGameState("india", [{ userId: "a" }, { userId: "b" }]);
  s.players[0].position = s.tiles.findIndex(t => t.type === "goToJail") - 3;
  return s;
};

test("go to jail deducts the fine and passes the turn", () => {
  const s = setup();
  const cash = s.players[0].cash;
  const { result } = roll(s, "a", [1, 2]);
  assert.equal(s.players[0].cash, cash - JAIL_FINE);
  assert.equal(s.tiles[s.players[0].position].type, "jail");
  assert.equal(s.turnIndex, 1);
  assert.equal(result.jail.paid, true);
});

test("without enough cash the turn passes once the fine is settled", () => {
  const s = setup();
  s.players[0].cash = 100;
  roll(s, "a", [1, 2]);
  assert.equal(s.turnIndex, 0);
  s.players[0].cash = 1500;
  settleDebt(s, "a");
  assert.equal(s.players[0].cash, 1000);
  assert.equal(s.turnIndex, 1);
});
