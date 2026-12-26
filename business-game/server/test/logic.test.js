import test from "node:test";
import assert from "node:assert/strict";
import { newGameState, roll, startAuction, bidAuction, mortgage, score, LOAN_AMOUNT } from "../src/game/engine.js";
import { aiRoll } from "../src/game/ai.js";

const game = () => newGameState("india", [{ userId: "a" }, { userId: "b", kind: "ai" }]);

test("auction bids start at half the price", () => {
  const s = game();
  roll(s, "a", [1, 0]);
  const tile = s.tiles.find(t => t.id === s.pendingPurchaseTileId);
  startAuction(s, "a", tile.id);
  assert.throws(() => bidAuction(s, "a", 1), /Minimum bid/);
  bidAuction(s, "a", Math.ceil(tile.price / 2));
});

test("mortgaging does not change net worth", () => {
  const s = game(), me = s.players[0];
  const tile = s.tiles.find(t => t.type === "property");
  tile.ownerId = "a";
  me.properties = [tile.id];
  const before = score(me, s.tiles);
  mortgage(s, "a", tile.id);
  assert.equal(score(me, s.tiles), before);
});

test("AI takes a further loan before going bankrupt", () => {
  const s = game(), bot = s.players[1];
  s.turnIndex = 1;
  Object.assign(bot, { cash: 0, loans: LOAN_AMOUNT, pendingDebt: { amount: 500, to: null } });
  aiRoll(s, "b");
  assert.equal(bot.bankrupt, false);
  assert.ok(bot.loans > LOAN_AMOUNT);
});
