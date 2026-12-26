import test from "node:test";
import assert from "node:assert/strict";
import Room from "../src/models/Room.js";
import { newGameState } from "../src/game/engine.js";
import { joinRoom, removePlayer } from "../src/services/roomService.js";
import { replyingBot } from "../src/game/botChat.js";

test("the next player gets a timer when the current one quits", () => {
  const s = newGameState("india", [{ userId: "a" }, { userId: "b" }, { userId: "c" }]);
  removePlayer(s, "a");
  assert.ok(Date.parse(s.turnDeadline) > Date.now());
});

test("the first turn has a timer once a friend joins", async t => {
  const room = {
    board: "india", matchLength: "classic", version: 0,
    members: [{ userId: "a", seat: 0, status: "active", kind: "human" }],
    state: newGameState("india", [{ userId: "a" }]),
    markModified() {}, async save() {}
  };
  t.mock.method(Room, "findOne", async () => room);
  await joinRoom("ABC123", { _id: "b", username: "B" });
  assert.equal(room.state.phase, "playing");
  assert.ok(Date.parse(room.state.turnDeadline) > Date.now());
});

test("bots stay out of chat between humans unless addressed", () => {
  const human = { kind: "human", status: "active" };
  const bot = { kind: "ai", status: "active", displayName: "DiceQueen 🤖" };
  const table = [human, human, bot];
  assert.equal(replyingBot(table, "nice move"), null);
  assert.equal(replyingBot(table, "dicequeen hello"), bot);
  assert.equal(replyingBot(table, "are you a bot?"), bot);
  assert.equal(replyingBot([human, bot], "nice move"), bot);
});
