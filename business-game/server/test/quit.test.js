import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Room from "../src/models/Room.js";
import User from "../src/models/User.js";
import { quitAndClone, joinRoom, startOnlineMatch } from "../src/services/roomService.js";
import { newGameState, sellProperty, redeemMortgage, declareBankruptcy } from "../src/game/engine.js";

const id = () => String(new mongoose.Types.ObjectId());

// Database calls are replaced, so this checks only who gets which result.
async function quit(kinds) {
  const ids = kinds.map(id);
  const members = ids.map((userId, seat) => ({ userId, seat, displayName: "p" + seat, kind: kinds[seat], status: "active" }));
  const parent = { _id: id(), board: "india", mode: "online", matchId: "m", matchLength: "classic", branchDepth: 0, version: 0, chat: [], members,
    state: newGameState("india", members), save: async () => {}, markModified() {} };
  const updates = new Map();
  mongoose.startSession = async () => ({ withTransaction: fn => fn(), endSession: async () => {} });
  Room.findById = () => ({ session: async () => parent });
  Room.prototype.save = async function () { return this; };
  User.findById = () => ({ select: async () => ({ rating: 1000, gamesPlayed: 1, gamesWon: 1 }) });
  User.updateOne = async (filter, update) => updates.set(String(filter._id), update);
  const child = await quitAndClone(parent._id, ids[0]);
  return { ids, updates, child };
}

test("leaving a two player match is a loss for one and a win for the other", async () => {
  const { ids, updates } = await quit(["human", "human"]);
  assert.equal(updates.get(ids[0]).$set.rating, 988);
  assert.equal(updates.get(ids[0]).$inc.gamesWon, 0);
  assert.equal(updates.get(ids[1]).$set.rating, 1012);
  assert.equal(updates.get(ids[1]).$inc.gamesWon, 1);
});

test("leaving an AI match is a loss too", async () => {
  const { ids, updates, child } = await quit(["human", "ai", "ai", "ai"]);
  assert.equal(child, null);
  assert.equal(updates.get(ids[0]).$set.rating, 988);
  assert.equal(updates.get(ids[0]).$inc.gamesWon, 0);
});

test("a lone player gets three AI opponents", async () => {
  const members = [{ userId: id(), seat: 0, displayName: "me", kind: "human", status: "active" }];
  const room = { _id: id(), mode: "online", board: "india", matchLength: "classic", version: 0, members, state: newGameState("india", members) };
  Room.updateOne = async () => ({ modifiedCount: 1 });
  assert.equal(await startOnlineMatch(room), true);
  assert.equal(room.state.players.length, 4);
  assert.equal(room.state.phase, "playing");
  assert.equal(room.members.filter(m => m.kind === "ai").length, 3);
  assert.equal(await startOnlineMatch(room), false);
});

test("a player who left cannot join the same match again", async () => {
  const state = newGameState("india", [{ userId: "x", displayName: "x" }]);
  state.leftIds = ["y"];
  Room.findOne = async () => ({ state, members: [] });
  await assert.rejects(joinRoom("ABC", { _id: "y" }), /left this match/);
});

test("nothing can be sold or redeemed after the match ends", () => {
  const s = newGameState("india", [{ userId: "a" }, { userId: "b" }]);
  const tile = s.tiles.find(t => t.type === "property");
  tile.ownerId = "a";
  s.phase = "finished";
  assert.throws(() => sellProperty(s, "a", tile.id));
  tile.mortgaged = true;
  assert.throws(() => redeemMortgage(s, "a", tile.id));
  assert.throws(() => declareBankruptcy(s, "a"));
});
