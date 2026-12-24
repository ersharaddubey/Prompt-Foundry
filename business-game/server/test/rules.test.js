import test from "node:test";
import assert from "node:assert/strict";
import { newGameState, roll, finishTurn, takeLoan, enforceTurnDeadline } from "../src/game/engine.js";

const game = (length) => newGameState("india", [{ userId: "a" }, { userId: "b" }], length);

test("every card outcome works", () => {
  const random = Math.random;
  try {
    for (const type of ["chance-1", "community-1"]) for (let n = 0; n < 5; n++) {
      const s = game();
      Math.random = () => (n + 0.5) / 5;
      s.players[0].position = s.tiles.findIndex(t => t.id === type) - 3;
      assert.ok(roll(s, "a", [1, 2]).result.card);
    }
  } finally { Math.random = random; }
});

test("loans stop at 50,000", () => {
  const s = game();
  for (let i = 0; i < 5; i++) takeLoan(s, "a");
  assert.throws(() => takeLoan(s, "a"), /limit/);
});

test("the game ends after the last round with a winner", () => {
  const s = game("quick");
  s.round = 10;
  s.players[1].cash += 1;
  s.turnIndex = 1;
  finishTurn(s, "b");
  assert.equal(s.phase, "finished");
  assert.equal(s.winnerId, "b");
});

test("an absent player is skipped or made bankrupt", () => {
  const s = game();
  const late = () => new Date(Date.now() - 200000).toISOString();
  s.turnDeadline = late();
  assert.equal(enforceTurnDeadline(s), true);
  assert.equal(s.turnIndex, 1);
  Object.assign(s.players[1], { hasRolled: true, cash: 0, pendingDebt: { amount: 500, to: null } });
  s.turnDeadline = late();
  assert.equal(enforceTurnDeadline(s), true);
  assert.equal(s.phase, "finished");
  assert.equal(s.winnerId, "a");
});
