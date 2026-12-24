import test from "node:test";
import assert from "node:assert/strict";
import { newGameState, roll, finishTurn, settleDebt, declareBankruptcy, currentPlayer, sellProperty } from "../src/game/engine.js";

const setup = (ids = ["a", "b"]) => {
  const s = newGameState("india", ids.map(userId => ({ userId })));
  const tile = s.tiles.find(t => t.type === "property");
  tile.ownerId = "b";
  return { s, tile, me: s.players[0], owner: s.players[1] };
};

test("rent moves from visitor to owner and scales with level", () => {
  const { s, tile, me, owner } = setup();
  tile.level = 1;
  roll(s, "a", [0, tile.position]);
  settleDebt(s, "a");
  assert.equal(me.cash, 15000 - tile.rent * 2);
  assert.equal(owner.cash, 15000 + tile.rent * 2);
});

test("mortgaged tile charges nothing", () => {
  const { s, tile, me } = setup();
  tile.mortgaged = true;
  roll(s, "a", [0, tile.position]);
  assert.equal(me.cash, 15000);
});

test("unpaid rent becomes debt that blocks end turn", () => {
  const { s, tile, me, owner } = setup();
  me.cash = 0;
  roll(s, "a", [0, tile.position]);
  assert.throws(() => finishTurn(s, "a"), /debt/);
  me.cash = tile.rent;
  settleDebt(s, "a");
  assert.equal(owner.cash, 15000 + tile.rent);
  assert.equal(currentPlayer(s).userId, "b");
});

test("bankruptcy passes the turn to the next player", () => {
  const { s, tile, me } = setup(["a", "b", "c"]);
  me.cash = 0;
  roll(s, "a", [0, tile.position]);
  declareBankruptcy(s, "a");
  assert.equal(currentPlayer(s).userId, "b");
});

test("selling a property raises the cash to settle a debt", () => {
  const { s, tile, me } = setup();
  const mine = s.tiles.filter(t => t.type === "property")[1];
  mine.ownerId = "a";
  me.cash = 0;
  roll(s, "a", [0, tile.position]);
  sellProperty(s, "a", mine.id);
  settleDebt(s, "a");
  assert.equal(me.pendingDebt, null);
  assert.equal(mine.ownerId, null);
});
