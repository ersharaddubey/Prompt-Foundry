import test from "node:test";
import assert from "node:assert/strict";
import { fail } from "../src/game/errors.js";
import { newGameState, roll } from "../src/game/engine.js";

test("rule errors carry a client status", () => {
  assert.equal(fail("Room full").status, 409);
  const state = newGameState("india", [{ userId: "a", seat: 0 }, { userId: "b", seat: 1 }], "classic");
  state.phase = "playing";
  assert.throws(() => roll(state, "b"), { message: "Not your turn", status: 409 });
  assert.throws(() => roll(state, "z"), { status: 404 });
});
