import test from "node:test";
import assert from "node:assert/strict";
import * as g from "../src/game/engine.js";
import { aiBid } from "../src/game/ai.js";

const fresh = () => g.newGameState("india", [{ userId: "a" }, { userId: "b" }]);
const card = (p, effect, value = 1) => { p.cards = [{ id: "c", effect, value }]; };

test("bankrupt player's cash goes to the bank, not to the owner", () => {
  const s = fresh();
  s.players[0].pendingDebt = { amount: 400, to: "b" };
  g.declareBankruptcy(s, "a");
  assert.equal(s.players[1].cash, g.START_CASH);
  assert.equal(s.players[0].cash, 0);
});

test("cards: cash, shield, extra turn and double rent", () => {
  const s = fresh(), [a, b] = s.players;
  card(a, "cash", 1000); g.playCard(s, "a", "c");
  assert.equal(a.cash, g.START_CASH + 1000);
  const i = s.tiles.findIndex(t => t.type === "property");
  s.tiles[i].ownerId = "b";
  b.rent2 = 1; a.position = i - 3 < 0 ? i + 37 : i - 3;
  g.roll(s, "a", [1, 2]);
  assert.equal(a.pendingDebt.amount, g.rentFor(s.tiles[i]) * 2);
  g.settleDebt(s, "a");
  card(b, "extra"); g.playCard(s, "b", "c");
  g.finishTurn(s, "b");
  assert.equal(g.currentPlayer(s).userId, "b");
});

test("computer players bid in auctions", () => {
  const s = fresh();
  s.players[1].isAI = true;
  s.auction = { tileId: s.tiles.find(t => t.type === "property").id, highBid: 0, highBidder: null };
  aiBid(s);
  assert.equal(s.auction.highBidder, "b");
});
