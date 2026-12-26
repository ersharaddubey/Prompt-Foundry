import test from "node:test";
import assert from "node:assert/strict";
import * as g from "../src/game/engine.js";

const game = () => g.newGameState("india", [{ userId: "a" }, { userId: "b" }]);
const props = (s) => s.tiles.filter(t => t.type === "property");

test("loan is 10,000 each time and repay rejects bad amounts", () => {
  const s = game(), a = s.players[0];
  g.takeLoan(s, "a", 999999);
  assert.deepEqual([a.cash, a.loans], [25000, 10000]);
  for (const bad of [-1000000, 0, "500", undefined, NaN, 1.5]) assert.throws(() => g.repayLoan(s, "a", bad));
  g.repayLoan(s, "a", 99999);
  assert.deepEqual([a.cash, a.loans], [15000, 0]);
});

test("auction needs your turn, stays open, then sells to the highest bid", () => {
  const s = game(), tile = props(s)[0];
  s.players[0].position = tile.position - 3;
  assert.throws(() => g.startAuction(s, "a", tile.id));
  g.roll(s, "a", [1, 2]);
  assert.throws(() => g.startAuction(s, "b", tile.id), /turn/);
  g.startAuction(s, "a", tile.id);
  g.bidAuction(s, "a", Math.ceil(tile.price / 2));
  assert.throws(() => g.closeAuction(s, "a"), /open/);
  assert.throws(() => g.buy(s, "a", tile.id), /Auction/);
  assert.throws(() => g.bidAuction(s, "b", 999999), /cash/);
  g.bidAuction(s, "b", tile.price);
  s.auction.endsAt = 0;
  g.closeAuction(s, "a");
  assert.equal(tile.ownerId, "b");
  assert.equal(s.players[1].cash, 15000 - tile.price);
  assert.equal(s.turnIndex, 1);
});

test("only the receiver can accept, and property and cash move", () => {
  const s = game(), tile = props(s)[0];
  tile.ownerId = "a";
  s.players[0].properties = [tile.id];
  assert.throws(() => g.proposeTrade(s, "a", { to: "b", offerTileIds: [tile.id], offerCash: -5 }));
  g.proposeTrade(s, "a", { to: "b", offerTileIds: [tile.id], requestCash: 3000, from: "b" });
  const { id } = s.tradeOffers[0];
  assert.throws(() => g.respondTrade(s, "a", id, true));
  g.respondTrade(s, "b", id, true);
  assert.equal(tile.ownerId, "b");
  assert.deepEqual(s.players.map(p => p.cash), [18000, 12000]);
  assert.deepEqual(s.players[1].properties, [tile.id]);
});

test("a big loan gets no free relief", () => {
  const s = game(), tile = props(s)[0];
  Object.assign(tile, { ownerId: "a", mortgaged: true });
  Object.assign(s.players[0], { loans: 30000, position: s.tiles.length - 2, properties: [tile.id] });
  g.roll(s, "a", [1, 2]);
  assert.equal(s.players[0].loanOffer, null);
  assert.equal(tile.mortgaged, true);
});

test("building needs your own turn and a normal property", () => {
  const s = game(), tile = props(s)[0];
  tile.ownerId = "b";
  assert.throws(() => g.build(s, "b", tile.id), /turn/);
  tile.ownerId = "a";
  tile.mortgaged = true;
  assert.throws(() => g.build(s, "a", tile.id), /here/);
  tile.mortgaged = false;
  g.build(s, "a", tile.id);
  assert.equal(tile.level, 1);
});
