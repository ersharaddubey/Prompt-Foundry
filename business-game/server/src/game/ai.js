import { roll, buy, build, playCard, finishTurn, score, takeLoan, mortgage, settleDebt, declareBankruptcy, currentPlayer, sellProperty, repayLoan } from "./engine.js";

const SETTINGS = {
  easy: { reserve: 1800, buyChance: 0.45, buildReserve: 5000 },
  medium: { reserve: 1000, buyChance: 0.75, buildReserve: 3500 },
  hard: { reserve: 500, buyChance: 1, buildReserve: 2000 }
};

function resolveAiDebt(state, player, events) {
  if (!player.pendingDebt) return true;
  while (player.cash < player.pendingDebt.amount && player.loans < 10000) {
    const remaining = 10000 - player.loans;
    const needed = player.pendingDebt.amount - player.cash;
    const allowed = [1000, 2000, 5000].find(n => n >= needed && n <= remaining) || [5000, 2000, 1000].find(n => n <= remaining);
    if (!allowed) break;
    try { takeLoan(state, player.userId, allowed); } catch { break; }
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

export function runAiTurn(state, userId, difficulty = "medium") {
  const level = SETTINGS[difficulty] ? difficulty : "medium";
  const rules = SETTINGS[level];
  const player = state.players.find(p => String(p.userId) === String(userId));
  if (!player || !player.isAI || player.bankrupt) throw new Error("AI player is unavailable");
  if (String(currentPlayer(state)?.userId) !== String(player.userId)) throw new Error("It is not the AI turn");

  const events = [];
  if (!resolveAiDebt(state, player, events)) return events;
  if (String(currentPlayer(state)?.userId) !== String(player.userId)) return events;

  // Pay the loan back with whatever is above the safety cushion.
  const spare = Math.min(player.loans || 0, player.cash - rules.reserve);
  if (spare > 0 && state.phase === "playing") {
    repayLoan(state, player.userId, spare);
    events.push({ type: "ai_loan_repaid", amount: spare });
  }

  const diceEvent = roll(state, player.userId);
  events.push({ type: "ai_roll", userId: player.userId, name: player.name, dice: diceEvent.result.dice, tile: diceEvent.result.tile });
  if (!resolveAiDebt(state, player, events)) return events;
  // Jail ends the turn on its own.
  if (String(currentPlayer(state)?.userId) !== String(player.userId)) return events;

  if (diceEvent.result.purchaseAvailable) {
    const tile = state.tiles[player.position];
    const canAfford = player.cash - tile.price >= rules.reserve;
    if (canAfford && Math.random() <= rules.buyChance) {
      buy(state, player.userId, tile.id);
      events.push({ type: "ai_purchase", tileId: tile.id });
    }
  }

  const cards = [...(player.cards || [])];
  for (const card of cards) {
    if (card.effect === "cash" || card.effect === "shield" || card.effect === "extra" ||
        card.effect === "rent2" || card.effect === "jailFree" || card.effect === "transport2" ||
        (card.effect === "opponentTax" && state.players.some(p => p !== player && p.cash > 0))) {
      playCard(state, player.userId, card.id);
      events.push({ type: "ai_card", cardId: card.id });
    }
  }

  if (level !== "easy") {
    const groups = [...new Set(state.tiles.filter(t => t.type === "property" && String(t.ownerId) === String(player.userId)).map(t => t.group))];
    for (const groupName of groups) {
      const group = state.tiles.filter(t => t.type === "property" && t.group === groupName);
      const candidate = group.find(t => t.level < 4 && !t.mortgaged);
      if (candidate && group.every(t => String(t.ownerId) === String(player.userId)) &&
          player.cash - Math.round(candidate.price * 0.5) >= rules.buildReserve) {
        try {
          build(state, player.userId, candidate.id, "house");
          events.push({ type: "ai_build", tileId: candidate.id });
        } catch { /* A failed optional investment must not skip the AI turn. */ }
      }
    }
  }

  const beforeScore = score(player, state.tiles);
  // Buying already ends the turn.
  if (player.hasRolled && String(currentPlayer(state)?.userId) === String(player.userId)) finishTurn(state, player.userId);
  events.push({ type: "ai_turn_complete", userId: player.userId, difficulty: level, netWorth: beforeScore });
  return events;
}
