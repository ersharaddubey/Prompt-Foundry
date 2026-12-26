import test from "node:test";
import assert from "node:assert/strict";
import { removePlayer } from "../src/services/roomService.js";
import { newGameState, currentPlayer, roll } from "../src/game/engine.js";

const members = ["a", "b", "c"].map(id => ({ userId: id, displayName: id }));

test("turn passes to the next player when the player on turn leaves", () => {
  const s = newGameState("india", members);
  s.turnIndex = 1;
  s.turnDeadline = new Date().toISOString();
  removePlayer(s, "b");
  assert.equal(currentPlayer(s).userId, "c");
  assert.ok(Date.parse(s.turnDeadline) > Date.now()); // next player gets a fresh timer
});

test("turn stays put with a bankrupt player in the list", () => {
  const s = newGameState("india", members);
  s.players[0].bankrupt = true;
  s.turnIndex = 1;
  removePlayer(s, "b");
  assert.equal(currentPlayer(s).userId, "c");
});

test("repaying below the limit cancels the force sale", () => {
  const s = newGameState("india", members);
  const tile = s.tiles.find(t => t.type === "property");
  const me = s.players[0];
  tile.ownerId = "a";
  me.properties = [tile.id];
  me.loans = 40000;
  me.loanOffer = { type: "force-sell", tileId: tile.id };
  roll(s, "a", [1, 1]);
  assert.equal(tile.ownerId, "a");
});
