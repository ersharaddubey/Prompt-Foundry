import crypto from "node:crypto";
import { BOARDS } from "./boards.js";
import { drawCard } from "./cards.js";

export const START_CASH = 15000;
export const TURN_DECISION_SECONDS = 30;
export const LOAN_AMOUNT = 10000;
const TURN_DECISION_MS = TURN_DECISION_SECONDS * 1000;

function clearDecisionWindow(s) {
  s.turnDeadline = null;
  s.pendingPurchaseTileId = null;
}
function openDecisionWindow(s, purchaseTileId = null) {
  s.turnDeadline = new Date(Date.now() + TURN_DECISION_MS).toISOString();
  s.pendingPurchaseTileId = purchaseTileId || null;
}

function normalizeTiles(source) {
  const list = Array.isArray(source) ? source : (source?.tiles || BOARDS.india);
  return list.map((t, i) => ({
    ...t,
    position: typeof t.position === "number" ? t.position : i,
    ownerId: t.ownerId ?? null,
    level: t.level ?? 0,
    mortgaged: t.mortgaged ?? false
  }));
}

export const newGameState = (board, members, matchLength = "classic") => {
  const boardKey = typeof board === "string" ? board : board?.key || "india";
  const tileSource =
    typeof board === "object" && (Array.isArray(board) || board?.tiles)
      ? board
      : (BOARDS[boardKey] || BOARDS.india);

  return {
    boardKey,
    matchLength,
    phase: members?.length >= 2 ? "playing" : "waiting",
    turnIndex: 0,
    tiles: normalizeTiles(tileSource),
    players: (members || []).map(m => ({
      userId: m.userId || m._id,
      name: m.username || m.displayName || m.name || "Player",
      cash: START_CASH,
      position: 0,
      properties: [],
      loans: 0,
      bankrupt: false,
      isAI: !!m.isAI || m.kind === "ai",
      hasRolled: false
    })),
    dice: null,
    lastDice: null,
    tradeOffers: [],
    auction: null,
    round: 1,
    turnDeadline: null,
    pendingPurchaseTileId: null
  };
};

export const rollDice = () => [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];

export function roll(s, userId, dice = rollDice()) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  if (!me || me.bankrupt) throw new Error("Player not in game");
  const alive = s.players.filter(p => !p.bankrupt);
  const current = alive[s.turnIndex % alive.length];
  if (String(current.userId) !== String(userId)) throw new Error("Not your turn");
  if (s.phase !== "playing") throw new Error("Game not playing");
  if (me.hasRolled) throw new Error("Already rolled this turn");
  const total = dice[0] + dice[1];
  const old = me.position;
  me.position = (old + total) % s.tiles.length;
  if (old + total >= s.tiles.length) me.cash += 2000;
  me.hasRolled = true;
  s.dice = dice;
  s.lastDice = dice;
  const tile = s.tiles[me.position];
  const canBuy = tile && !tile.ownerId && ["property","transport","utility"].includes(tile.type);
  openDecisionWindow(s, canBuy ? tile.id : null);
  return { state: s, result: { dice, tile: tile?.name, tileId: tile?.id, turnDeadline: s.turnDeadline, purchaseAvailable: !!canBuy, position: me.position } };
}

export function buy(s, userId, tileId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  const tile = s.tiles.find(t => t.id === tileId || String(t.position) === String(tileId));
  if (!me || !tile) throw new Error("Invalid");
  if (tile.ownerId) throw new Error("Owned");
  if (me.position !== tile.position) throw new Error("Not on tile");
  if (me.cash < (tile.price||0)) throw new Error("No cash");
  me.cash -= tile.price||0;
  tile.ownerId = me.userId;
  me.properties = [...(me.properties||[]), tile.id];
  clearDecisionWindow(s);
  return finishTurn(s, userId);
}

export function passPurchase(s, userId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  if (!me) throw new Error("No player");
  if (!me.hasRolled) throw new Error("Roll first");
  clearDecisionWindow(s);
  return finishTurn(s, userId);
}

export function enforceTurnDeadline(s) {
  if (s.phase !== "playing" || !s.turnDeadline) return false;
  const due = Date.parse(s.turnDeadline);
  if (!Number.isFinite(due) || Date.now() < due) return false;
  const alive = s.players.filter(p => !p.bankrupt);
  const current = alive[s.turnIndex % alive.length];
  if (!current || current.isAI || !current.hasRolled) return false;
  try {
    clearDecisionWindow(s);
    finishTurn(s, current.userId);
    return true;
  } catch {
    return false;
  }
}

export function build(s,userId,tileId,type="house") {
  const me = s.players.find(p => String(p.userId) === String(userId));
  const tile = s.tiles.find(t => t.id === tileId);
  if (!me || !tile || String(tile.ownerId) !== String(userId)) throw new Error("Cannot build");
  const cost = 2000;
  if (me.cash < cost) throw new Error("No cash");
  if ((tile.level||0) >= 4) throw new Error("Max");
  me.cash -= cost;
  tile.level = (tile.level||0)+1;
  return s;
}

export function mortgage(s,userId,tileId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  const tile = s.tiles.find(t => t.id === tileId);
  if (!me || !tile || String(tile.ownerId) !== String(userId)) throw new Error("Cannot mortgage");
  if (tile.mortgaged) throw new Error("Already");
  tile.mortgaged = true;
  me.cash += Math.floor((tile.price||0)/2);
  return s;
}

export function redeemMortgage(s,userId,tileId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  const tile = s.tiles.find(t => t.id === tileId);
  if (!me || !tile || !tile.mortgaged) throw new Error("Cannot redeem");
  const cost = Math.floor((tile.price||0)/2 * 1.1);
  if (me.cash < cost) throw new Error("No cash");
  me.cash -= cost;
  tile.mortgaged = false;
  return s;
}

export function takeLoan(s,userId,amount) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  if (!me) throw new Error("No player");
  // Fixed single-shot loan: always ₹10,000 per take
  const grant = LOAN_AMOUNT;
  me.cash += grant;
  me.loans = (me.loans||0) + grant;
  return s;
}

export function repayLoan(s,userId,amount) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  if (!me) throw new Error("No player");
  const pay = Math.min(amount, me.loans||0, me.cash);
  me.cash -= pay;
  me.loans -= pay;
  return s;
}

export function settleDebt(s,userId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  if (!me?.pendingDebt) throw new Error("No debt");
  if (me.cash < me.pendingDebt.amount) throw new Error("No cash");
  me.cash -= me.pendingDebt.amount;
  const owner = s.players.find(p => String(p.userId) === String(me.pendingDebt.to));
  if (owner) owner.cash += me.pendingDebt.amount;
  me.pendingDebt = null;
  return s;
}

export function declareBankruptcy(s,userId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  if (!me) throw new Error("No player");
  me.bankrupt = true;
  me.cash = 0;
  for (const t of s.tiles) {
    if (String(t.ownerId) === String(userId)) { t.ownerId = null; t.level = 0; t.mortgaged = false; }
  }
  me.properties = [];
  if (s.players.filter(p => !p.bankrupt).length <= 1) s.phase = "finished";
  return s;
}

export function startAuction(s,userId,tileId) {
  const tile = s.tiles.find(t => t.id === tileId);
  if (!tile || tile.ownerId) throw new Error("Cannot auction");
  s.auction = { tileId, highBid: 0, highBidder: null, endsAt: Date.now()+60000 };
  return s;
}

export function bidAuction(s,userId,amount) {
  if (!s.auction) throw new Error("No auction");
  if (amount <= s.auction.highBid) throw new Error("Bid too low");
  s.auction.highBid = amount;
  s.auction.highBidder = userId;
  return s;
}

export function closeAuction(s,userId) {
  if (!s.auction) throw new Error("No auction");
  const tile = s.tiles.find(t => t.id === s.auction.tileId);
  const winner = s.players.find(p => String(p.userId) === String(s.auction.highBidder));
  if (winner && tile && winner.cash >= s.auction.highBid) {
    winner.cash -= s.auction.highBid;
    tile.ownerId = winner.userId;
    winner.properties = [...(winner.properties||[]), tile.id];
  }
  s.auction = null;
  return s;
}

export function proposeTrade(s,userId,offer) {
  const id = crypto.randomUUID();
  s.tradeOffers = [...(s.tradeOffers||[]), { id, from: userId, ...offer, status: "pending" }];
  return s;
}

export function respondTrade(s,userId,tradeId,accept) {
  const trade = (s.tradeOffers||[]).find(t => t.id === tradeId);
  if (!trade || trade.status !== "pending") throw new Error("No trade");
  trade.status = accept ? "accepted" : "declined";
  return s;
}

export function playCard(s,userId,cardId) {
  return s;
}

export function finishTurn(s,userId) {
  const alive = s.players.filter(p => !p.bankrupt);
  const current = alive[s.turnIndex % alive.length];
  if (String(current.userId) !== String(userId)) throw new Error("Not your turn");
  current.hasRolled = false;
  clearDecisionWindow(s);
  s.turnIndex = (s.turnIndex + 1) % alive.length;
  if (s.turnIndex === 0) s.round = (s.round||1)+1;
  return s;
}

export const score=(p,tiles)=>p.cash-p.loans-(p.pendingDebt?.amount||0)+(p.properties||[]).reduce((n,id)=>{const t=tiles.find(x=>x.id===id);return n+(t?.mortgaged?0:(t?.price||0)*(1+(t?.level||0)*.5));},0);
