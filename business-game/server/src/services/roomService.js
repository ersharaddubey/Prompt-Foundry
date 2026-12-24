import crypto from "node:crypto";
import mongoose from "mongoose";
import Room from "../models/Room.js";
import User from "../models/User.js";
import { newGameState, score, currentPlayer } from "../game/engine.js";
import { runAiTurn } from "../game/ai.js";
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
};
// Rating moves only against human opponents, so games against AI cannot push the leaderboard.
async function recordResult(userId, { won, opponentIds, player, tiles }) {
  const user = await User.findById(userId).select("rating gamesPlayed gamesWon achievements");
  if (!user) return;
  const ratings = [];
  for (const id of opponentIds) {
    const other = await User.findById(id).select("rating");
    if (other) ratings.push(Number(other.rating) || 1000);
  }
  const update = { $inc: { gamesPlayed: 1, gamesWon: won ? 1 : 0 } };
  if (ratings.length) {
    const rating = Number(user.rating) || 1000;
    const average = ratings.reduce((sum, value) => sum + value, 0) / ratings.length;
    const expected = 1 / (1 + Math.pow(10, (average - rating) / 400));
    update.$set = { rating: Math.max(100, Math.round(rating + 24 * ((won ? 1 : 0) - expected))) };
  }
  const unlocked = [];
  if (!user.gamesPlayed) unlocked.push("first_match");
  if (won && !user.gamesWon) unlocked.push("first_victory");
  if (player && score(player, tiles) >= 30000) unlocked.push("empire_builder");
  if ((player?.properties?.length || 0) >= 5) unlocked.push("property_collector");
  if (player && !player.loans && !player.pendingDebt) unlocked.push("debt_free");
  if (unlocked.length) update.$addToSet = { achievements: { $each: unlocked } };
  await User.updateOne({ _id: userId }, update);
}

async function recordMatch(state, members, leaverIds = []) {
  const humans = members.filter(member => member.kind === "human").map(member => String(member.userId));
  for (const id of humans) {
    await recordResult(id, {
      won: String(state.winnerId) === id,
      opponentIds: [...humans, ...leaverIds].filter(other => other !== id),
      player: state.players.find(player => String(player.userId) === id),
      tiles: state.tiles
    });
  }
}

export async function createRoom({ board, mode, matchLength = "classic", user }) {
  const members = [{ userId: user._id, seat: 0, displayName: user.username, rating: user.rating, kind: "human" }];
  const room = new Room({ roomCode: code(), matchId: crypto.randomUUID(), board, mode, branchId: crypto.randomUUID(), members, matchLength, state: newGameState(board, members, matchLength), expiresAt: expires() });
  await room.save();
  return room;
}
export async function joinRoom(roomCode, user) {
  const room = await Room.findOne({ roomCode, status: { $in: ["waiting", "active"] }, expiresAt: { $gt: new Date() } });
  if (!room) throw Error("Room not found or expired");
  const existing = room.members.find(m => String(m.userId) === String(user._id));
  if (existing?.status === "active") return room;
  if ((room.state.leftIds || []).includes(String(user._id))) throw Error("You left this match and cannot join it again");
  if ((room.state.round || 1) > 1) throw Error("This match is already under way. Join a new table");
  const active = room.members.filter(m => m.status === "active");
  if (active.length >= 4) throw Error("Room full");
  const seat = [0, 1, 2, 3].find(n => !active.some(m => m.seat === n));
  if (existing) { existing.status = "active"; existing.seat = seat; existing.displayName = user.username; }
  else room.members.push({ userId: user._id, seat, displayName: user.username, kind: "human", status: "active" });
  room.state.players = room.state.players || [];
  const statePlayer = room.state.players.find(p => String(p.userId) === String(user._id));
  if (!statePlayer) room.state.players.push(newGameState(room.board, [{ userId: user._id, displayName: user.username || "Player", rating: user.rating, seat }], room.matchLength).players[0]);
  if (room.state.players.length >= 2) room.state.phase = "playing";
  room.status = "active";
  room.lastActivityAt = new Date(); room.expiresAt = expires(); room.version++;
  room.markModified("state");
  await room.save();
  return room;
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
      if (!parent) throw Error("Room not found");
      const active = parent.members.filter(m => m.status === "active");
      const quitter = active.find(m => String(m.userId) === String(userId));
      if (!quitter) throw Error("No active membership");
      const survivors = active.filter(m => String(m.userId) !== String(userId));
      parent.lastActivityAt = new Date(); parent.expiresAt = expires(); parent.version++;
      if (!survivors.length) { await parent.save({ session }); return; }
      quitter.status = "left";
      const humanIds = survivors.filter(m => m.kind === "human").map(m => String(m.userId));
      // Leaving a running match counts as a loss.
      if (parent.state.phase === "playing") {
        const before = JSON.parse(JSON.stringify(parent.state));
        results.push(() => recordResult(String(userId), {
          won: false, opponentIds: humanIds,
          player: before.players.find(p => String(p.userId) === String(userId)), tiles: before.tiles
        }));
      }
      // Only AI left: nothing to continue, and leaving must not count as a win.
      if (!survivors.some(m => m.kind === "human")) { parent.status = "archived"; await parent.save({ session }); return; }
      const childState = JSON.parse(JSON.stringify(parent.state));
      for (const member of survivors) member.status = "left";
      const wasRunning = childState.phase === "playing";
      removePlayer(childState, String(userId));
      childState.leftIds = [...(childState.leftIds || []), String(userId)];
      // If an AI is now on turn, let it play so the table does not get stuck.
      for (let i = 0; i < 8 && childState.phase === "playing" && currentPlayer(childState)?.isAI; i++) {
        const bot = currentPlayer(childState);
        runAiTurn(childState, bot.userId, bot.aiDifficulty);
      }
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
      if (wasRunning && childState.phase === "finished") results.push(() => recordMatch(childState, child.members, [String(userId)]));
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
    const error = new Error("This room changed because another action was saved. Refresh the game and try again.");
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
