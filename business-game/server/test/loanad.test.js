import test from "node:test";
import assert from "node:assert/strict";
import { newGameState, roll, takeLoan, repayLoan } from "../src/game/engine.js";

test("unpaid laps are counted and repaying the loan resets them", () => {
  const s = newGameState("india", [{ userId: "a" }, { userId: "b" }]);
  const me = s.players[0];
  const passStart = () => {
    s.turnIndex = 0;
    me.hasRolled = false;
    me.pendingDebt = null;
    me.position = s.tiles.length - 2;
    roll(s, "a", [1, 1]);
  };
  takeLoan(s, "a");
  passStart();
  assert.equal(me.loanLaps, 1);
  passStart();
  assert.equal(me.loanLaps, 2);
  repayLoan(s, "a", me.loans);
  assert.equal(me.loanLaps, 0);
  takeLoan(s, "a");
  passStart();
  assert.equal(me.loanLaps, 1);
});
