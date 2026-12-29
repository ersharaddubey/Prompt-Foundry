import { fail } from "./errors.js";
import { roll, buy, build, playCard, finishTurn, score, takeLoan, mortgage, settleDebt, declareBankruptcy, currentPlayer, sellProperty, repayLoan, LOAN_AMOUNT, LOAN_CAP } from "./engine.js";

const RULES = { reserve: 1000, buyChance: 0.75, buildReserve: 3500 };

function resolveAiDebt(state, player, events) {
  if (!player.pendingDebt) return true;
  while (player.cash < player.pendingDebt.amount && (player.loans || 0) + LOAN_AMOUNT <= LOAN_CAP) {
    takeLoan(state, player.userId);
  }
  for (const tile of state.tiles.filter(t => String(t.ownerId) === String(player.userId) && !t.mortgaged && !t.level)) {
    if (player.cash >= player.pendingDebt.amount) break;
    try { mortgage(state, player.userId, tile.id); } catch { /* Skip ineligible assets. */ }
  }
  for (const tile of state.tiles.filter(t => String(t.ownerId) === String(player.userId) && !t.mortgaged)) {
    if (player.cash >= player.pendingDebt.amount) break;
    sellProperty(state, player.userId, tile.id);
  }
  if (player.cash >= player.pendingDebt.amount) {
    settleDebt(state, player.userId);
    events.push({ type: "ai_debt_settled" });
    return true;
  }
  declareBankruptcy(state, player.userId);
  events.push({ type: "ai_bankruptcy" });
  return false;
}

function activeBot(state, userId) {
  const player = state.players.find(p => String(p.userId) === String(userId));
  if (!player || !player.isAI || player.bankrupt) throw fail("AI player is unavailable");
  if (String(currentPlayer(state)?.userId) !== String(player.userId)) throw fail("It is not the AI turn");
  return player;
}
const isTurn = (state, player) => String(currentPlayer(state)?.userId) === String(player.userId);

// First half of a computer turn: roll, move and pay whatever the tile asks.
export function aiRoll(state, userId) {
  const player = activeBot(state, userId);
  const events = [];
  if (!resolveAiDebt(state, player, events) || !isTurn(state, player)) return events;
  const spare = Math.min(player.loans || 0, player.cash - RULES.reserve);
  if (spare > 0 && state.phase === "playing") repayLoan(state, player.userId, spare);
  for (const card of [...(player.cards || [])]) playCard(state, player.userId, card.id);
  const cashBefore = player.cash;
  const { result } = roll(state, player.userId);
  events.push({ type: "ai_roll", userId: player.userId, name: player.name, dice: result.dice, tile: result.tile, paid: Math.max(0, cashBefore - player.cash) });
  resolveAiDebt(state, player, events);
  return events;
}

// Decided before the button is shown, so what players see is what happens.
export function aiWantsBuy(state, userId) {
  const player = activeBot(state, userId);
  const tile = state.tiles[player.position];
  return Boolean(player.hasRolled && !player.pendingDebt && ["property", "transport", "utility"].includes(tile.type) && !tile.ownerId &&
    tile.purchaseAvailable !== false && player.cash - tile.price >= RULES.reserve && Math.random() <= RULES.buyChance);
}

// Second half: buy, build and pass the turn.
export function aiFinish(state, userId, wantsBuy = aiWantsBuy(state, userId)) {
  const player = activeBot(state, userId);
  const events = [];
  if (!resolveAiDebt(state, player, events) || !isTurn(state, player)) return events;
  const tile = state.tiles[player.position];
  if (wantsBuy) {
    try {
      buy(state, player.userId, tile.id);
      events.push({ type: "ai_purchase", tileId: tile.id, tile: tile.name, price: tile.price });
    } catch { /* not for sale on this turn */ }
  }
  for (const card of [...(player.cards || [])]) {
    if (["cash", "shield", "extra", "rent2", "jailFree", "transport2"].includes(card.effect) ||
        (card.effect === "opponentTax" && state.players.some(p => p !== player && p.cash > 0))) playCard(state, player.userId, card.id);
  }
  const owned = state.tiles.filter(t => t.type === "property" && String(t.ownerId) === String(player.userId));
  for (const groupName of new Set(owned.map(t => t.group))) {
    const group = state.tiles.filter(t => t.type === "property" && t.group === groupName);
    const candidate = group.find(t => t.level < 4 && !t.mortgaged);
    if (candidate && group.every(t => String(t.ownerId) === String(player.userId)) &&
        player.cash - Math.round(candidate.price * 0.5) >= RULES.buildReserve) {
      try { build(state, player.userId, candidate.id, "house"); } catch { /* optional investment */ }
    }
  }
  if (player.hasRolled && isTurn(state, player)) finishTurn(state, player.userId);
  return events;
}

export function runAiTurn(state, userId) {
  const events = aiRoll(state, userId);
  const player = state.players.find(p => String(p.userId) === String(userId));
  if (state.phase === "playing" && player && !player.bankrupt && isTurn(state, player) && player.hasRolled) events.push(...aiFinish(state, userId));
  events.push({ type: "ai_turn_complete", userId });
  return events;
}

// Computer players bid up to 80% of the price, keeping their cash reserve.
export function aiBid(state) {
  const a = state.auction;
  if (!a) return;
  const price = state.tiles.find(t => t.id === a.tileId)?.price || 0;
  const next = Math.max(Math.ceil(price / 2), a.highBid + 100);
  if (next > price * 0.8) return;
  const bot = state.players.find(p => p.isAI && !p.bankrupt && String(p.userId) !== String(a.highBidder) && p.cash - next >= RULES.reserve);
  if (bot) { a.highBid = next; a.highBidder = bot.userId; }
}
