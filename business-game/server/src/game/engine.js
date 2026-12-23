import crypto from "node:crypto";
import { BOARDS } from "./boards.js";
import { drawCard } from "./cards.js";

export const START_CASH = 15000;
const RENT_MULTIPLIERS = [1, 2, 4, 7, 10];
const BUSINESS_COST = [0, 2000, 4000, 6000, 8000];

export function newGameState(boardKey = "india", matchLength = "classic") {
  const board = BOARDS[boardKey] || BOARDS.india;
  const tiles = board.tiles.map((t, i) => ({
    ...t,
    id: t.id || `t${i}`,
    position: i,
    ownerId: null,
    level: 0,
    mortgaged: false,
    purchaseAvailable: ["property", "transport", "utility"].includes(t.type)
  }));
  return {
    boardKey: board.key || boardKey,
    matchLength,
    phase: "waiting",
    turnIndex: 0,
    tiles,
    players: [],
    dice: null,
    lastAction: null,
    tradeOffers: [],
    round: 1,
    createdAt: new Date()
  };
}

export function score(player, tiles = []) {
  if (!player || player.bankrupt) return 0;
  let value = player.cash || 0;
  for (const t of tiles) {
    if (String(t.ownerId) !== String(player.userId)) continue;
    if (t.mortgaged) value += Math.floor((t.price || 0) / 2);
    else value += (t.price || 0) + (t.level || 0) * 1500;
  }
  value -= player.loans || 0;
  return Math.max(0, value);
}

export function rollDice() {
  return [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
}

export function applyRoll(state, playerId, dice) {
  const players = state.players || [];
  const me = players.find(p => String(p.userId) === String(playerId));
  if (!me || me.bankrupt) throw new Error("Player not in game");
  const current = players[state.turnIndex % players.length];
  if (String(current.userId) !== String(playerId)) throw new Error("Not your turn");
  if (state.phase !== "playing") throw new Error("Game not playing");

  const total = dice[0] + dice[1];
  let pos = (me.position + total) % state.tiles.length;
  if (me.position + total >= state.tiles.length) me.cash += 2000;
  me.position = pos;
  const tile = state.tiles[pos];
  state.dice = dice;
  state.lastAction = { type: "roll", playerId, dice, tile: tile?.name };

  let result = { dice, tile: tile?.name, tileId: tile?.id };

  if (tile?.type === "tax") {
    const amount = tile.tax || 1000;
    me.cash -= amount;
    result.tax = amount;
  } else if (tile?.type === "card") {
    const card = drawCard(tile.deck || "chance");
    result.card = card;
    if (card.cash) me.cash += card.cash;
    if (card.moveTo != null) me.position = card.moveTo;
  } else if (tile?.type === "goToJail") {
    me.position = state.tiles.findIndex(t => t.type === "jail") || 10;
    me.inJail = true;
  }

  if (dice[0] !== dice[1]) {
    state.turnIndex = (state.turnIndex + 1) % players.filter(p => !p.bankrupt).length;
  }
  return { state, result };
}

export function purchase(state, playerId, tileId) {
  const me = state.players.find(p => String(p.userId) === String(playerId));
  const tile = state.tiles.find(t => t.id === tileId || t.position === Number(tileId));
  if (!me || !tile) throw new Error("Invalid purchase");
  if (tile.ownerId) throw new Error("Already owned");
  if (me.position !== tile.position) throw new Error("Not on this tile");
  const price = tile.price || 0;
  if (me.cash < price) throw new Error("Not enough cash");
  me.cash -= price;
  tile.ownerId = me.userId;
  return state;
}

export function buildBusiness(state, playerId, tileId) {
  const me = state.players.find(p => String(p.userId) === String(playerId));
  const tile = state.tiles.find(t => t.id === tileId);
  if (!me || !tile || String(tile.ownerId) !== String(playerId)) throw new Error("Cannot build");
  if (tile.type !== "property") throw new Error("Not a property");
  const next = (tile.level || 0) + 1;
  if (next > 4) throw new Error("Max level");
  const cost = BUSINESS_COST[next] || 2000;
  if (me.cash < cost) throw new Error("Not enough cash");
  me.cash -= cost;
  tile.level = next;
  return state;
}

export function mortgage(state, playerId, tileId) {
  const me = state.players.find(p => String(p.userId) === String(playerId));
  const tile = state.tiles.find(t => t.id === tileId);
  if (!me || !tile || String(tile.ownerId) !== String(playerId)) throw new Error("Cannot mortgage");
  if (tile.mortgaged) throw new Error("Already mortgaged");
  if (tile.level) throw new Error("Sell businesses first");
  tile.mortgaged = true;
  me.cash += Math.floor((tile.price || 0) / 2);
  return state;
}

export function takeLoan(state, playerId, amount = 2000) {
  const me = state.players.find(p => String(p.userId) === String(playerId));
  if (!me) throw new Error("Player not found");
  me.cash += amount;
  me.loans = (me.loans || 0) + amount;
  return state;
}

export function settleDebt(state, playerId) {
  const me = state.players.find(p => String(p.userId) === String(playerId));
  if (!me?.pendingDebt) throw new Error("No debt");
  if (me.cash < me.pendingDebt.amount) throw new Error("Not enough cash");
  me.cash -= me.pendingDebt.amount;
  me.pendingDebt = null;
  return state;
}

export function declareBankruptcy(state, playerId) {
  const me = state.players.find(p => String(p.userId) === String(playerId));
  if (!me) throw new Error("Player not found");
  me.bankrupt = true;
  me.cash = 0;
  for (const t of state.tiles) {
    if (String(t.ownerId) === String(playerId)) {
      t.ownerId = null;
      t.level = 0;
      t.mortgaged = false;
    }
  }
  const alive = state.players.filter(p => !p.bankrupt);
  if (alive.length <= 1) state.phase = "finished";
  return state;
}

export function payRentIfNeeded(state, playerId) {
  const me = state.players.find(p => String(p.userId) === String(playerId));
  if (!me) return state;
  const tile = state.tiles[me.position];
  if (!tile?.ownerId || String(tile.ownerId) === String(playerId) || tile.mortgaged) return state;
  const owner = state.players.find(p => String(p.userId) === String(tile.ownerId));
  if (!owner || owner.bankrupt) return state;
  let rent = tile.rent || Math.floor((tile.price || 0) * 0.1);
  if (tile.level) rent *= RENT_MULTIPLIERS[tile.level] || 1;
  if (me.cash >= rent) {
    me.cash -= rent;
    owner.cash += rent;
  } else {
    me.pendingDebt = { amount: rent, to: owner.userId };
  }
  return state;
}
