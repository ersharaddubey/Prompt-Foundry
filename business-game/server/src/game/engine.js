import crypto from "node:crypto";
import { BOARDS } from "./boards.js";
import { drawCard } from "./cards.js";

export const RENT_RATE = 0.1;
export const LOAN_CAP = 50000;
export const REST_BONUS = 500;
const ROUNDS = { quick: 10, classic: 25, empire: 50 };
const ROLL_MS = 120000;   // time to roll before the turn is skipped
const DEBT_GRACE_MS = 90000; // extra time to raise money before the bank steps in
export const START_CASH = 15000;
export const TURN_DECISION_SECONDS = 30;
export const LOAN_AMOUNT = 10000;
export const JAIL_FINE = 500;
export const LOAN_INTEREST_RATE = 0.05;
export const LOAN_MAX_INTEREST_CAP = 10000;
export const LOAN_FORCE_SELL_THRESHOLD = 50000;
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

function mostExpensiveOwned(s, userId) {
  const owned = (s.tiles || []).filter(t => String(t.ownerId) === String(userId) && !t.mortgaged);
  if (!owned.length) return null;
  return owned.reduce((best, t) => ((t.price || 0) > (best.price || 0) ? t : best), owned[0]);
}

function releasePropertyToBank(s, tile, userId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  if (!me || !tile) return 0;
  // A mortgaged property was already paid for by the mortgage.
  const payout = tile.mortgaged ? 0 : Math.floor((tile.price || 0) / 2);
  tile.ownerId = null;
  tile.level = 0;
  tile.mortgaged = false;
  me.properties = (me.properties || []).filter(id => id !== tile.id);
  me.cash += payout;
  return payout;
}

const RENT_MULTIPLIERS = [1, 2, 4, 7, 10];

export function currentPlayer(s) {
  const alive = s.players.filter(p => !p.bankrupt);
  return alive[s.turnIndex % alive.length];
}

export function rentFor(tile) {
  if (!tile || tile.mortgaged) return 0;
  // From the price, so rooms saved with older rent values use the same rate.
  const base = Math.round((tile.price || 0) * RENT_RATE);
  return base * (RENT_MULTIPLIERS[tile.level || 0] ?? 1);
}

function chargeRent(s, me, tile) {
  if (!tile?.ownerId || String(tile.ownerId) === String(me.userId)) return null;
  const owner = s.players.find(p => String(p.userId) === String(tile.ownerId));
  let amount = rentFor(tile);
  if (!owner || owner.bankrupt || amount <= 0) return null;
  if (use(me, "shield")) return null;
  if (use(owner, "rent2")) amount *= 2;
  if (tile.type === "transport" && use(owner, "transport2")) amount *= 2;
  me.pendingDebt = { amount, to: owner.userId, tileId: tile.id, reason: "rent" };
  return { amount, to: owner.userId, toName: owner.name, paid: false };
}

export function chargeRoundInterest(s) {
  const events = [];
  for (const p of s.players || []) {
    if (p.bankrupt || !(p.loans > 0)) continue;
    const interest = Math.ceil(p.loans * LOAN_INTEREST_RATE);
    if (interest <= 0) continue;
    if (p.cash >= interest) {
      p.cash -= interest;
      events.push({ userId: p.userId, type: "interest-paid", amount: interest });
    } else {
      const short = interest - p.cash;
      p.cash = 0;
      p.loans = (p.loans || 0) + short;
      events.push({ userId: p.userId, type: "interest-rolled", amount: interest, rolled: short });
    }
  }
  return events;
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
      hasRolled: false,
      loanOffer: null
    })),
    dice: null,
    lastDice: null,
    tradeOffers: [],
    auction: null,
    round: 1,
    turnDeadline: null,
    pendingPurchaseTileId: null,
    lastInterestEvents: []
  };
};

export const rollDice = () => [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];

// No loan relief or forgiveness. At the force-sell limit the bank makes the player sell.
function applyStartLoanPressure(s, me) {
  me.loanOffer = null;
  // Laps completed while a loan is unpaid. The app shows an ad from the second one.
  me.loanLaps = me.loans > 0 ? (me.loanLaps || 0) + 1 : 0;
  if ((me.loans || 0) < LOAN_FORCE_SELL_THRESHOLD) return;
  const top = mostExpensiveOwned(s, me.userId);
  if (top) me.loanOffer = { type: "force-sell", tileId: top.id, tileName: top.name, price: top.price || 0 };
}

export function roll(s, userId, dice = rollDice()) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  if (!me || me.bankrupt) throw new Error("Player not in game");
  const alive = s.players.filter(p => !p.bankrupt);
  const current = alive[s.turnIndex % alive.length];
  if (String(current.userId) !== String(userId)) throw new Error("Not your turn");
  if (s.phase !== "playing") throw new Error("Game not playing");
  if (me.hasRolled) throw new Error("Already rolled this turn");
  if (me.loanOffer?.type === "force-sell") {
    const tile = s.tiles.find(t => t.id === me.loanOffer.tileId && String(t.ownerId) === String(userId));
    // Repaying below the limit before rolling cancels the sale.
    if (tile && (me.loans || 0) >= LOAN_FORCE_SELL_THRESHOLD) releasePropertyToBank(s, tile, userId);
    me.loanOffer = null;
  }
  const total = dice[0] + dice[1];
  const old = me.position;
  me.position = (old + total) % s.tiles.length;
  const passedStart = old + total >= s.tiles.length;
  if (passedStart) {
    me.cash += 2000;
    applyStartLoanPressure(s, me);
    if ((me.cards?.length || 0) < 3) me.cards = [...(me.cards || []), drawCard()];
  }
  me.hasRolled = true;
  s.dice = dice;
  s.lastDice = dice;
  const out = land(s, me);
  const tile = s.tiles[me.position];
  const canBuy = tile && !tile.ownerId && ["property","transport","utility"].includes(tile.type);
  openDecisionWindow(s, canBuy ? tile.id : null);
  return {
    state: s,
    result: {
      dice, tile: tile?.name, tileId: tile?.id, turnDeadline: s.turnDeadline,
      purchaseAvailable: !!canBuy, position: me.position, passedStart, loanOffer: me.loanOffer, ...out
    }
  };
}

const owe = (me, amount, tileId, reason) => { me.pendingDebt = { amount, to: null, tileId, reason }; };

function land(s, me, depth = 0) {
  const tile = s.tiles[me.position];
  if (tile.type === "goToJail") {
    if (me.jailFree > 0) { me.jailFree -= 1; return { card: "Jail free card used. You stay out of jail." }; }
    const jailAt = s.tiles.findIndex(t => t.type === "jail");
    if (jailAt >= 0) me.position = jailAt;
    owe(me, JAIL_FINE, tile.id, "jail");
    return { jail: { amount: JAIL_FINE, paid: false } };
  }
  if (tile.type === "tax" && tile.amount > 0 && !use(me, "shield")) owe(me, tile.amount, tile.id, "tax");
  if (tile.type === "rest") { me.cash += REST_BONUS; return { card: "Rest House: you get $" + REST_BONUS + "." }; }
  if (tile.type === "card" && depth === 0) return drawTileCard(s, me, tile);
  const rent = chargeRent(s, me, tile);
  return rent ? { rent } : {};
}

function moveTo(s, me, position) {
  if (position < me.position) { me.cash += 2000; applyStartLoanPressure(s, me); }
  me.position = position;
}

function drawTileCard(s, me, tile) {
  const chest = /community/i.test(tile.name);
  const n = Math.floor(Math.random() * 5);
  const say = (text, more = {}) => ({ ...more, card: (chest ? "Community Chest: " : "Chance: ") + text });
  const gain = (amount) => { me.cash += amount; return say("you get $" + amount + "."); };
  const pay = () => { owe(me, 1000, tile.id, "card"); return say("pay $1000."); };
  if (!chest) {
    if (n === 0) { moveTo(s, me, 0); return say("advance to Start and collect $2000."); }
    if (n === 1) return pay();
    if (n === 2) { moveTo(s, me, (me.position + 3) % s.tiles.length); return say("move forward 3 spaces.", land(s, me, 1)); }
    if (n === 3) { me.jailFree = (me.jailFree || 0) + 1; return say("you got a Get out of Jail free card."); }
    return gain(1500);
  }
  if (n === 0) {
    const next = [...s.tiles.keys()].map(i => (me.position + 1 + i) % s.tiles.length).find(i => s.tiles[i].type === "transport");
    moveTo(s, me, next);
    return say("advance to " + s.tiles[next].name + ".", land(s, me, 1));
  }
  if (n === 1) return gain(1000);
  if (n === 2) return gain(2000);
  if (n === 3) return pay();
  const free = s.tiles.filter(t => t.type === "property" && !t.ownerId);
  if (!free.length) return gain(1000);
  const won = free[Math.floor(Math.random() * free.length)];
  won.ownerId = me.userId;
  me.properties = [...(me.properties || []), won.id];
  return say("you won " + won.name + " for free.");
}

export function acceptLoanOffer(s, userId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  if (!me?.loanOffer) throw new Error("No loan offer");
  const offer = me.loanOffer;
  const tile = s.tiles.find(t => t.id === offer.tileId && String(t.ownerId) === String(userId));
  // Rooms saved earlier may still hold a relief offer: drop it without giving anything.
  if (offer.type !== "force-sell") {
    me.loanOffer = null;
    return s;
  }
  if (tile) releasePropertyToBank(s, tile, userId);
  me.loanOffer = null;
  return s;
}

export function buy(s, userId, tileId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  const tile = s.tiles.find(t => t.id === tileId || String(t.position) === String(tileId));
  if (!me || !tile) throw new Error("Invalid");
  if (tile.ownerId) throw new Error("Owned");
  if (String(currentPlayer(s).userId) !== String(userId) || !me.hasRolled) throw new Error("Roll first");
  if (s.auction) throw new Error("Auction is running");
  if (me.position !== tile.position) throw new Error("Not on tile");
  if (me.cash < (tile.price||0)) throw new Error("No cash");
  me.cash -= tile.price||0;
  tile.ownerId = me.userId;
  note(s, me.userId, null, tile.price||0, tile.name + " khareeda");
  me.properties = [...(me.properties||[]), tile.id];
  clearDecisionWindow(s);
  return finishTurn(s, userId);
}

export function passPurchase(s, userId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  if (!me) throw new Error("No player");
  if (!me.hasRolled) throw new Error("Roll first");
  if (auctionRunning(s)) throw new Error("Auction is running");
  clearDecisionWindow(s);
  return finishTurn(s, userId);
}

export function enforceTurnDeadline(s) {
  if (s.phase !== "playing" || !s.turnDeadline) return false;
  const due = Date.parse(s.turnDeadline);
  if (!Number.isFinite(due) || Date.now() < due) return false;
  if (s.auction && !auctionRunning(s)) {
    closeAuction(s);
    return true;
  }
  const alive = s.players.filter(p => !p.bankrupt);
  const current = alive[s.turnIndex % alive.length];
  if (!current || current.isAI) return false;
  if (current.pendingDebt) {
    if (current.cash < current.pendingDebt.amount) {
      if (Date.now() < due + DEBT_GRACE_MS) return false;
      for (const t of s.tiles.filter(t => String(t.ownerId) === String(current.userId) && !t.mortgaged)) {
        if (current.cash >= current.pendingDebt.amount) break;
        sellProperty(s, current.userId, t.id);
      }
      if (current.cash < current.pendingDebt.amount) { declareBankruptcy(s, current.userId); return true; }
    }
    settleDebt(s, current.userId);
    return true;
  }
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
  if (!me || me.bankrupt || !tile || String(tile.ownerId) !== String(userId)) throw new Error("Cannot build");
  if (s.phase !== "playing" || String(currentPlayer(s).userId) !== String(userId)) throw new Error("Not your turn");
  if (tile.type !== "property" || tile.mortgaged) throw new Error("Cannot build here");
  if (me.pendingDebt) throw new Error("Settle your debt first");
  const cost = 2000;
  if (me.cash < cost) throw new Error("No cash");
  if ((tile.level||0) >= 4) throw new Error("Max");
  me.cash -= cost;
  tile.level = (tile.level||0)+1;
  return s;
}

export function sellProperty(s, userId, tileId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  const tile = s.tiles.find(t => t.id === tileId);
  if (s.phase !== "playing" || !me || me.bankrupt || !tile || String(tile.ownerId) !== String(userId)) throw new Error("Cannot sell");
  if (tile.mortgaged) throw new Error("Redeem the mortgage before selling");
  const buildRefund = (tile.level || 0) * 1000;
  releasePropertyToBank(s, tile, userId);
  me.cash += buildRefund;
  return s;
}

export function mortgage(s,userId,tileId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  const tile = s.tiles.find(t => t.id === tileId);
  if (!me || !tile || String(tile.ownerId) !== String(userId)) throw new Error("Cannot mortgage");
  if (s.phase !== "playing" || String(currentPlayer(s).userId) !== String(userId)) throw new Error("Not your turn");
  if (tile.level) throw new Error("Cannot mortgage a property with buildings");
  if (tile.mortgaged) throw new Error("Already");
  tile.mortgaged = true;
  me.cash += Math.floor((tile.price||0)/2);
  return s;
}

export function redeemMortgage(s,userId,tileId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  const tile = s.tiles.find(t => t.id === tileId);
  if (s.phase !== "playing" || !me || !tile || !tile.mortgaged || String(tile.ownerId) !== String(userId)) throw new Error("Cannot redeem");
  const cost = Math.floor((tile.price||0)/2 * 1.1);
  if (me.cash < cost) throw new Error("No cash");
  me.cash -= cost;
  tile.mortgaged = false;
  return s;
}

// Player who is still allowed to act: in the game, not bankrupt, match running.
function activePlayer(s, userId) {
  const p = s.players.find(p => String(p.userId) === String(userId));
  if (!p || p.bankrupt) throw new Error("No player");
  if (s.phase !== "playing") throw new Error("Game not playing");
  return p;
}
const wholeAmount = (n, min = 1) => {
  if (!Number.isSafeInteger(n) || n < min) throw new Error("Invalid amount");
  return n;
};

// Always exactly LOAN_AMOUNT per loan, whatever the client sends.
export function takeLoan(s,userId) {
  const me = activePlayer(s, userId);
  const nextLoans = (me.loans || 0) + LOAN_AMOUNT;
  if (nextLoans > LOAN_CAP) throw new Error("Loan limit reached: $50,000");
  if (!me.loans) me.loanLaps = 0;
  me.cash += LOAN_AMOUNT;
  me.loans = nextLoans;
  return s;
}

export function repayLoan(s,userId,amount) {
  const me = activePlayer(s, userId);
  const pay = Math.min(wholeAmount(amount), me.loans||0, me.cash);
  if (pay <= 0) throw new Error("Nothing to repay");
  me.cash -= pay;
  me.loans -= pay;
  if (!me.loans) me.loanLaps = 0;
  return s;
}

// Board ke beech dikhne wala hisaab. from/to null matlab bank.
function note(s, from, to, amount, what) {
  s.ledger = [...(s.ledger || []), { n: (s.ledger?.at(-1)?.n || 0) + 1, from: from ? String(from) : null, to: to ? String(to) : null, amount, what }].slice(-10);
}

export function settleDebt(s,userId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  if (!me?.pendingDebt) throw new Error("No debt");
  if (me.cash < me.pendingDebt.amount) throw new Error("No cash");
  me.cash -= me.pendingDebt.amount;
  const owner = s.players.find(p => String(p.userId) === String(me.pendingDebt.to));
  if (owner) owner.cash += me.pendingDebt.amount;
  const debtTile = s.tiles.find(t => t.id === me.pendingDebt.tileId);
  note(s, me.userId, owner?.userId, me.pendingDebt.amount, [debtTile?.name, me.pendingDebt.reason].filter(Boolean).join(" "));
  me.pendingDebt = null;
  // Paying ends the turn.
  if (me.hasRolled) finishTurn(s, userId);
  return s;
}

export function declareBankruptcy(s,userId) {
  const me = s.players.find(p => String(p.userId) === String(userId));
  if (!me) throw new Error("No player");
  if (me.bankrupt) throw new Error("Already bankrupt");
  if (s.phase !== "playing") throw new Error("Game not playing");
  const before = s.players.filter(p => !p.bankrupt);
  const turnPos = s.turnIndex % before.length;
  const myPos = before.indexOf(me);
  me.bankrupt = true;
  me.pendingDebt = null;
  me.hasRolled = false;
  if (myPos === turnPos) clearDecisionWindow(s);
  const nextPos = myPos < turnPos ? turnPos - 1 : turnPos;
  s.turnIndex = nextPos % Math.max(before.length - 1, 1);
  me.cash = 0;
  me.loans = 0;
  me.loanOffer = null;
  for (const t of s.tiles) {
    if (String(t.ownerId) === String(userId)) { t.ownerId = null; t.level = 0; t.mortgaged = false; }
  }
  me.properties = [];
  if (s.players.filter(p => !p.bankrupt).length <= 1) endGame(s);
  else s.turnDeadline = s.turnDeadline || new Date(Date.now() + ROLL_MS).toISOString();
  return s;
}

const AUCTION_MS = 60000;
const auctionRunning = (s) => !!s.auction && Date.now() < s.auction.endsAt;

// Only the player on turn, and only for the unowned property they just landed on.
export function startAuction(s,userId,tileId) {
  const me = activePlayer(s, userId);
  if (String(currentPlayer(s).userId) !== String(userId)) throw new Error("Not your turn");
  if (s.auction) throw new Error("An auction is already open");
  const tile = s.tiles.find(t => t.id === tileId);
  if (!me.hasRolled || !tile || tile.ownerId || s.pendingPurchaseTileId !== tile.id) throw new Error("Cannot auction");
  s.auction = { tileId, startedBy: me.userId, highBid: 0, highBidder: null, endsAt: Date.now() + AUCTION_MS };
  s.turnDeadline = new Date(s.auction.endsAt).toISOString();
  return s;
}

export function bidAuction(s,userId,amount) {
  const me = activePlayer(s, userId);
  if (!auctionRunning(s)) throw new Error("No auction");
  if (wholeAmount(amount) <= s.auction.highBid) throw new Error("Bid too low");
  // A property cannot go for less than half its price.
  const floor = Math.ceil((s.tiles.find(t => t.id === s.auction.tileId)?.price || 0) / 2);
  if (amount < floor) throw new Error("Minimum bid is $" + floor);
  if (amount > me.cash) throw new Error("No cash");
  s.auction.highBid = amount;
  s.auction.highBidder = me.userId;
  return s;
}

// Closes only after the bidding time is over, so others get a chance to bid.
export function closeAuction(s,userId) {
  if (!s.auction) throw new Error("No auction");
  if (auctionRunning(s)) throw new Error("Bidding is still open");
  const { tileId, startedBy, highBid, highBidder } = s.auction;
  const tile = s.tiles.find(t => t.id === tileId);
  const winner = s.players.find(p => String(p.userId) === String(highBidder) && !p.bankrupt);
  if (winner && tile && !tile.ownerId && winner.cash >= highBid) {
    const paid = highBid - (use(winner, "auction") ? Math.floor(highBid * 0.1) : 0);
    winner.cash -= paid;
    note(s, winner.userId, null, paid, tile.name + " auction me khareeda");
    tile.ownerId = winner.userId;
    winner.properties = [...(winner.properties||[]), tile.id];
  }
  s.auction = null;
  if (s.phase === "playing" && String(currentPlayer(s).userId) === String(startedBy)) finishTurn(s, startedBy);
  return s;
}

const MAX_OPEN_OFFERS = 5;

// Both sides must still have what the offer promises.
function tradeParties(s, t) {
  const from = activePlayer(s, t.from);
  const to = activePlayer(s, t.to);
  const owns = (p, ids) => ids.every(id => s.tiles.some(x => x.id === id && String(x.ownerId) === String(p.userId)));
  if (!owns(from, t.offerTileIds) || !owns(to, t.requestTileIds)) throw new Error("Property is no longer available");
  if (from.cash < t.offerCash || to.cash < t.requestCash) throw new Error("No cash");
  return { from, to };
}

export function proposeTrade(s,userId,offer = {}) {
  const ids = (v = []) => {
    if (!Array.isArray(v) || new Set(v).size !== v.length) throw new Error("Invalid trade");
    return [...v];
  };
  const trade = {
    id: crypto.randomUUID(), from: String(userId), to: String(offer.to || ""), status: "pending",
    offerTileIds: ids(offer.offerTileIds), requestTileIds: ids(offer.requestTileIds),
    offerCash: wholeAmount(offer.offerCash ?? 0, 0), requestCash: wholeAmount(offer.requestCash ?? 0, 0)
  };
  if (trade.to === trade.from) throw new Error("Cannot trade with yourself");
  if (!trade.offerTileIds.length && !trade.requestTileIds.length) throw new Error("A trade needs a property");
  if (tradeParties(s, trade).to.isAI) throw new Error("AI players do not trade");
  const open = (s.tradeOffers || []).filter(t => t.status === "pending");
  if (open.filter(t => t.from === trade.from).length >= MAX_OPEN_OFFERS) throw new Error("Too many open offers");
  s.tradeOffers = [...open, trade];
  return s;
}

// The receiver accepts or declines. The sender can only cancel.
export function respondTrade(s,userId,tradeId,accept) {
  const trade = (s.tradeOffers||[]).find(t => t.id === tradeId);
  if (!trade || trade.status !== "pending") throw new Error("No trade");
  const me = String(userId);
  if (me !== trade.to && !(me === trade.from && !accept)) throw new Error("Not your trade to answer");
  if (accept) {
    const { from, to } = tradeParties(s, trade);
    const move = (tileIds, giver, taker) => {
      for (const id of tileIds) s.tiles.find(x => x.id === id).ownerId = taker.userId;
      giver.properties = (giver.properties || []).filter(id => !tileIds.includes(id));
      taker.properties = [...(taker.properties || []), ...tileIds];
    };
    move(trade.offerTileIds, from, to);
    move(trade.requestTileIds, to, from);
    from.cash += trade.requestCash - trade.offerCash;
    to.cash += trade.offerCash - trade.requestCash;
    const net = trade.offerCash - trade.requestCash;
    if (net) note(s, net > 0 ? from.userId : to.userId, net > 0 ? to.userId : from.userId, Math.abs(net), "trade");
  }
  trade.status = accept ? "accepted" : "declined";
  return s;
}

export function playCard(s,userId,cardId) {
  const me = activePlayer(s, userId);
  if (String(currentPlayer(s).userId) !== String(userId)) throw new Error("Not your turn");
  const card = (me.cards || []).find(c => c.id === cardId);
  if (!card) throw new Error("No such card");
  me.cards = me.cards.filter(c => c.id !== cardId);
  if (card.effect === "cash") me.cash += card.value;
  else if (card.effect === "opponentTax") {
    for (const p of s.players) if (p !== me && !p.bankrupt) p.cash -= Math.min(p.cash, card.value);
  } else me[card.effect] = (me[card.effect] || 0) + 1; // used up when it applies
  return s;
}

const use = (p, effect) => p[effect] > 0 && Boolean(p[effect]--);

export function finishTurn(s,userId) {
  const alive = s.players.filter(p => !p.bankrupt);
  const current = alive[s.turnIndex % alive.length];
  if (String(current.userId) !== String(userId)) throw new Error("Not your turn");
  if (current.pendingDebt) throw new Error("Settle your debt or declare bankruptcy first");
  if (auctionRunning(s)) throw new Error("Auction is running");
  current.hasRolled = false;
  clearDecisionWindow(s);
  if (use(current, "extra")) {
    s.turnDeadline = new Date(Date.now() + ROLL_MS).toISOString();
    return s;
  }
  s.turnIndex = (s.turnIndex + 1) % alive.length;
  if (s.turnIndex === 0) {
    s.round = (s.round||1)+1;
    s.lastInterestEvents = chargeRoundInterest(s);
    if (s.round > (ROUNDS[s.matchLength] || ROUNDS.classic)) endGame(s);
  }
  if (s.phase === "playing") s.turnDeadline = new Date(Date.now() + ROLL_MS).toISOString();
  return s;
}

export const score=(p,tiles)=>p.cash-p.loans-(p.pendingDebt?.amount||0)+(p.properties||[]).reduce((n,id)=>{const t=tiles.find(x=>x.id===id);return n+(t?.mortgaged?Math.ceil((t.price||0)/2):(t?.price||0)*(1+(t?.level||0)*.5));},0);

function endGame(s) {
  const best = s.players.filter(p => !p.bankrupt).sort((a, b) => score(b, s.tiles) - score(a, s.tiles))[0];
  s.phase = "finished";
  s.winnerId = best?.userId || null;
  s.turnDeadline = null;
}
