import { fail } from "../game/errors.js";
import crypto from "node:crypto";
import mongoose from "mongoose";
import Room from "../models/Room.js";
import User from "../models/User.js";
import { newGameState, score, currentPlayer } from "../game/engine.js";
import { AI_NAMES, chatEntry } from "../game/botChat.js";
const turnEnds = () => new Date(Date.now() + 120000).toISOString();
const expires = () => new Date(Date.now() + Number(process.env.ROOM_TTL_DAYS || 30) * 86400000);
const code = () => crypto.randomBytes(3).toString("hex").toUpperCase();
export const removePlayer = (state, userId) => {
  const leavingId = String(userId);
  state.players = state.players || [];
  state.tiles = state.tiles || [];
  // turnIndex counts only players who are still in (not bankrupt).
  const inBefore = state.players.filter(p => !p.bankrupt);
  const turn = inBefore.length ? state.turnIndex % inBefore.length : 0;
  const order = [...inBefore.slice(turn), ...inBefore.slice(0, turn)];
  const currentId = order.find(p => String(p.userId) !== leavingId)?.userId;
  if (String(inBefore[turn]?.userId) === leavingId) { state.turnDeadline = null; state.pendingPurchaseTileId = null; }
  state.players = state.players.filter(p => String(p.userId) !== leavingId);
  state.tiles = state.tiles.map(t => String(t.ownerId) === leavingId
    ? { ...t, ownerId: null, level: 0, mortgaged: false }
    : t);
  state.players.forEach(p => {
    p.properties = (p.properties || []).filter(id => state.tiles.some(t => t.id === id && String(t.ownerId) === String(p.userId)));
    p.businesses = (p.businesses || []).filter(b => state.tiles.some(t => t.id === b.tileId && String(t.ownerId) === String(p.userId)));
  });
  if (state.pendingAuction) {
    state.pendingAuction.bids = (state.pendingAuction.bids || []).filter(b => String(b.userId) !== leavingId);
    if (String(state.pendingAuction.highestBidder) === leavingId) {
      const best = state.pendingAuction.bids.reduce((top, bid) => bid.amount > (top?.amount || 0) ? bid : top, null);
      state.pendingAuction.highestBid = best?.amount || 0;
      state.pendingAuction.highestBidder = best?.userId || null;
    }
  }
  state.trades = (state.trades || []).filter(t => String(t.fromUserId) !== leavingId && String(t.toUserId) !== leavingId);
  const nextIndex = state.players.filter(p => !p.bankrupt).findIndex(p => String(p.userId) === String(currentId));
  state.turnIndex = nextIndex >= 0 ? nextIndex : 0;
  const alive = state.players.filter(p => !p.bankrupt);
  if (alive.length <= 1 && state.phase !== "waiting") {
    state.phase = "finished";
    state.winnerId = alive[0]?.userId || null;
    state.turnDeadline = null;
  }
  if (state.phase === "playing" && !state.turnDeadline) state.turnDeadline = turnEnds();
};
// AI opponents count exactly like friends.
async function recordResult(userId, { won, player, players, tiles }) {
  const user = await User.findById(userId).select("rating gamesPlayed gamesWon achievements");
  if (!user) return;
  const opponents = players.filter(item => String(item.userId) !== userId);
  const opponentRating = opponents.length
    ? opponents.reduce((sum, item) => sum + (Number(item.rating) || 1000), 0) / opponents.length
    : 1000;
  const rating = Number(user.rating) || 1000;
  const expected = 1 / (1 + Math.pow(10, (opponentRating - rating) / 400));
  const update = {
    $set: { rating: Math.max(100, Math.round(rating + 24 * ((won ? 1 : 0) - expected))) },
    $inc: { gamesPlayed: 1, gamesWon: won ? 1 : 0 }
  };
  const unlocked = [];
  if (!user.gamesPlayed) unlocked.push("first_match");
  if (won && !user.gamesWon) unlocked.push("first_victory");
  if (player && score(player, tiles) >= 30000) unlocked.push("empire_builder");
  if ((player?.properties?.length || 0) >= 5) unlocked.push("property_collector");
  if (player && !player.loans && !player.pendingDebt) unlocked.push("debt_free");
  if (unlocked.length) update.$addToSet = { achievements: { $each: unlocked } };
  await User.updateOne({ _id: userId }, update);
}

async function recordMatch(state, members) {
  for (const member of members.filter(item => item.kind === "human")) {
    const id = String(member.userId);
    await recordResult(id, {
      won: String(state.winnerId) === id,
      player: state.players.find(player => String(player.userId) === id),
      players: state.players,
      tiles: state.tiles
    });
  }
}

export function addAiPlayers(room, count) {
  const active = room.members.filter(m => m.status === "active");
  const created = [];
  const limit = Math.min(count, 4 - active.length); // active grows inside the loop
  for (let i = 0; i < limit; i++) {
    const userId = new mongoose.Types.ObjectId();
    const seat = [0, 1, 2, 3].find(n => !active.some(m => m.seat === n));
    const free = AI_NAMES.filter(n => !active.some(m => m.displayName === `${n} 🤖`));
    const displayName = `${free[crypto.randomInt(free.length)]} 🤖`;
    const member = { userId, seat, displayName, kind: "ai", status: "active" };
    const bot = newGameState(room.board, [member], room.matchLength).players[0];
    bot.isAI = true;
    bot.name = displayName;
    // Keep state.players and members in lockstep so isAI can be recovered after Mongo load.
    room.state.players = room.state.players || [];
    room.state.players.push(bot);
    room.members.push(member);
    active.push(member);
    created.push({ userId: String(userId), name: bot.name });
  }
  if (room.state.players.length >= 2) room.state.phase = "playing";
  return created;
}

export const MATCH_WAIT_MS = 60000;

// Ends the online search: real players if any joined, otherwise computer players fill all four seats.
export async function startOnlineMatch(room) {
  if (room.state.phase !== "waiting" || room.mode === "friends") return false;
  if (room.state.players.length < 2 && !addAiPlayers(room, 3).length) return false;
  room.state.phase = "playing";
  room.state.turnDeadline = new Date(Date.now() + 120000).toISOString();
  room.chat = room.chat || [];
  for (const bot of room.members.filter(m => m.kind === "ai")) {
    room.chat.push(chatEntry(bot, `Hi! Main ${bot.displayName.replace(" 🤖", "")} hoon, AI player 🤖 All the best!`));
  }
  const version = Number(room.version || 0);
  const result = await Room.updateOne(
    { _id: room._id, version },
    { $set: { state: room.state, members: room.members, chat: room.chat, status: "active", version: version + 1, lastActivityAt: new Date(), expiresAt: expires() } }
  );
  if (result.modifiedCount !== 1) return false;
  room.status = "active";
  room.version = version + 1;
  return true;
}

async function findOrCreateOnline({ board, matchLength, user }) {
  const open = { mode: "online", board, matchLength, "state.phase": "waiting", "state.matchUntil": { $gt: new Date().toISOString() } };
  const mine = await Room.findOne({ ...open, members: { $elemMatch: { userId: user._id, status: "active" } } });
  if (mine) return mine;
  const room = await Room.findOne({ ...open, "members.userId": { $ne: user._id } }).sort({ createdAt: 1 });
  if (room && room.state.players.length < 4) {
    const seat = [0, 1, 2, 3].find(n => !room.members.some(m => m.status === "active" && m.seat === n));
    room.members.push({ userId: user._id, seat, displayName: user.username, rating: user.rating, kind: "human", status: "active" });
    room.state.players.push(newGameState(board, [{ userId: user._id, displayName: user.username, rating: user.rating, seat }], matchLength).players[0]);
    if (room.state.players.length === 4) {
      room.state.phase = "playing";
      room.status = "active";
      room.state.turnDeadline = new Date(Date.now() + 120000).toISOString();
    }
    room.version++;
    room.markModified("state");
    await room.save();
    return room;
  }
  return newRoom({ board, mode: "online", matchLength, user, matchUntil: new Date(Date.now() + MATCH_WAIT_MS).toISOString() });
}

async function newRoom({ board, mode, matchLength, user, matchUntil }) {
  const members = [{ userId: user._id, seat: 0, displayName: user.username, rating: user.rating, kind: "human", status: "active" }];
  const state = newGameState(board, members, matchLength);
  if (matchUntil) { state.matchUntil = matchUntil; state.phase = "waiting"; }
  const room = new Room({ roomCode: code(), matchId: crypto.randomUUID(), board, mode, branchId: crypto.randomUUID(), members, matchLength, state, expiresAt: expires() });
  await room.save();
  return room;
}

// One search at a time, so two players pressing the button together still meet.
let queue = Promise.resolve();
export function createRoom({ board, mode, matchLength = "classic", user }) {
  if (mode === "friends") return newRoom({ board, mode, matchLength, user });
  const next = queue.then(() => findOrCreateOnline({ board, matchLength, user }));
  queue = next.catch(() => {});
  return next;
}
export async function joinRoom(roomCode, user) {
  const room = await Room.findOne({ roomCode, status: { $in: ["waiting", "active"] }, expiresAt: { $gt: new Date() } });
  if (!room) throw fail("Room not found or expired", 404);
  const existing = room.members.find(m => String(m.userId) === String(user._id));
  if (existing?.status === "active") return room;
  if ((room.state.leftIds || []).includes(String(user._id))) throw fail("You left this match and cannot join it again", 403);
  const active = room.members.filter(m => m.status === "active");
  if (active.length >= 4) throw fail("Room full");
  const seat = [0, 1, 2, 3].find(n => !active.some(m => m.seat === n));
  if (existing) { existing.status = "active"; existing.seat = seat; existing.displayName = user.username; }
  else room.members.push({ userId: user._id, seat, displayName: user.username, kind: "human", status: "active" });
  room.state.players = room.state.players || [];
  const statePlayer = room.state.players.find(p => String(p.userId) === String(user._id));
  if (!statePlayer) room.state.players.push(newGameState(room.board, [{ userId: user._id, displayName: user.username || "Player", rating: user.rating, seat }], room.matchLength).players[0]);
  if (room.state.players.length >= 2) {
    room.state.phase = "playing";
    room.state.turnDeadline = room.state.turnDeadline || turnEnds();
  }
  room.status = "active";
  room.lastActivityAt = new Date(); room.expiresAt = expires(); room.version++;
  room.markModified("state");
  await room.save();
  return room;
}
// The first player to ask opens a friends table; everyone after joins that same table.
export async function rematchRoom(id, user) {
  const old = await Room.findById(id);
  if (!old || !old.members.some(m => String(m.userId) === String(user._id) && m.status === "active")) throw fail("Room not found", 404);
  if (old.state.phase !== "finished") throw fail("Match abhi khatam nahi hua");
  if (!old.state.rematchCode) {
    const next = await newRoom({ board: old.board, mode: "friends", matchLength: old.matchLength, user });
    const claimed = await Room.updateOne({ _id: old._id, "state.rematchCode": { $exists: false } }, { $set: { "state.rematchCode": next.roomCode } });
    const parent = await Room.findById(id);
    if (claimed.modifiedCount === 1) return { room: next, parent };
    await Room.deleteOne({ _id: next._id });
    return { room: await joinRoom(parent.state.rematchCode, user) };
  }
  return { room: await joinRoom(old.state.rematchCode, user) };
}
export async function quitAndClone(id, userId) {
  const session = await mongoose.startSession();
  let child = null;
  let results = [];
  try {
    await session.withTransaction(async () => {
      child = null;
      results = [];
      const parent = await Room.findById(id).session(session);
      if (!parent) throw fail("Room not found", 404);
      const active = parent.members.filter(m => m.status === "active");
      const quitter = active.find(m => String(m.userId) === String(userId));
      if (!quitter) throw fail("No active membership", 403);
      const survivors = active.filter(m => String(m.userId) !== String(userId));
      parent.lastActivityAt = new Date(); parent.expiresAt = expires(); parent.version++;
      if (!survivors.length) { await parent.save({ session }); return; }
      quitter.status = "left";
      // Leaving a running match counts as a loss.
      if (parent.state.phase === "playing") {
        const before = JSON.parse(JSON.stringify(parent.state));
        results.push(() => recordResult(String(userId), {
          won: false, players: before.players, tiles: before.tiles,
          player: before.players.find(p => String(p.userId) === String(userId))
        }));
      }
      // Only AI left: nothing to continue, and leaving must not count as a win.
      if (!survivors.some(m => m.kind === "human")) { parent.status = "archived"; await parent.save({ session }); return; }
      const childState = JSON.parse(JSON.stringify(parent.state));
      for (const member of survivors) member.status = "left";
      const wasRunning = childState.phase === "playing";
      removePlayer(childState, String(userId));
      childState.leftIds = [...(childState.leftIds || []), String(userId)];
      parent.status = "archived";
      await parent.save({ session });
      child = new Room({
        roomCode: code(), matchId: parent.matchId, board: parent.board, mode: parent.mode, matchLength: parent.matchLength, status: childState.phase === "finished" ? "finished" : "active",
        parentRoomId: parent._id, branchId: crypto.randomUUID(), branchDepth: parent.branchDepth + 1,
        members: survivors.map(m => ({ userId: m.userId, seat: m.seat, displayName: m.displayName, kind: m.kind, status: "active" })),
        chat: parent.chat || [], state: childState, version: parent.version + 1, lastActivityAt: new Date(), expiresAt: expires(),
        history: [{ type: "branch_created", parentRoomId: parent._id, quitterId: String(userId) }]
      });
      await child.save({ session });
      if (wasRunning && childState.phase === "finished") results.push(() => recordMatch(childState, child.members));
    });
    for (const record of results) await record().catch(error => console.error("result not recorded", error.message));
    return child;
  } finally { await session.endSession(); }
}
export async function resumeRoom(userId) {
  return Room.findOne({ members: { $elemMatch: { userId, status: "active" } }, status: { $in: ["waiting", "active"] }, expiresAt: { $gt: new Date() } }).sort({ lastActivityAt: -1 });
}
export async function saveRoom(room, action) {
  const newlyFinished = room.state.phase === "finished" && room.status !== "finished";
  const expectedVersion = Number(room.version || 0);
  const nextVersion = expectedVersion + 1;
  const now = new Date();
  const nextExpiry = expires();
  const historyEntry = { action, version: nextVersion, at: now };
  const result = await Room.updateOne(
    { _id: room._id, version: expectedVersion },
    {
      $set: { state: room.state, status: room.state.phase === "finished" ? "finished" : "active", version: nextVersion, lastActivityAt: now, expiresAt: nextExpiry },
      $push: { history: { $each: [historyEntry], $slice: -200 } }
    }
  );
  if (result.modifiedCount !== 1) {
    const error = fail("This room changed because another action was saved. Refresh the game and try again.");
    error.status = 409;
    throw error;
  }
  room.version = nextVersion;
  room.status = room.state.phase === "finished" ? "finished" : "active";
  room.lastActivityAt = now;
  room.expiresAt = nextExpiry;
  if (Array.isArray(room.history)) {
    room.history.push(historyEntry);
    if (room.history.length > 200) room.history = room.history.slice(-200);
  }
  if (newlyFinished) await recordMatch(room.state, room.members);
  return room;
}
