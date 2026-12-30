import { randomUUID, randomInt } from "node:crypto";

// Scripted chat for computer players. Their names carry a 🤖 and they say so when asked.
export const AI_NAMES = ["RocketRaja", "DiceQueen", "LuckyTiger", "CityBoss", "CoinMaster", "TurboPanda", "MegaMogul", "StarTrader"];

const pick = list => list[randomInt(list.length)];

const ASKS_IF_BOT = /\b(bot|ai|robot|computer|human|real|insaan|ladki|ladka|girl|boy)\b/i;

const REPLIES = [
  [ASKS_IF_BOT, ["I’m an AI player 🤖, not a human.", "To be honest, I’m a computer (AI) player 🤖"]],
  [/\b(hi|hii+|hello|hey|namaste)\b/i, ["Hii! 👋 Ready for the game?", "Hello 😄 all the best!"]],
  [/\b(bye|chalta|chalti)\b/i, ["Bye! Let’s play again 👋"]],
  [/\b(rent|paisa|paise|money|loan)\b/i, ["Money comes and goes 😅", "Even my battery went low seeing that rent 😂"]],
  [/\b(jaldi|fast|slow|wait)\b/i, ["My turn is coming up ⏳", "Be patient 😄"]],
  [/\b(win|jeet|haar|lose|gg)\b/i, ["The game isn’t over yet 😎", "GG! This is fun"]],
  [/\b(good|nice|mast|wah|great)\b/i, ["Thank you! 😊", "You’re playing great too 👏"]],
];
const FALLBACK = ["Haha 😄", "Alright! Now watch the dice 🎲", "Hmm, something to think about 🤔", "Nice 👍"];

export function botReply(text) {
  const hit = REPLIES.find(([pattern]) => pattern.test(text));
  return pick(hit ? hit[1] : FALLBACK);
}

export const chatEntry = (bot, message) => ({ id: randomUUID(), userId: String(bot.userId), username: bot.displayName, message, createdAt: new Date() });

// A named bot answers. Otherwise one answers only a lone human, or anyone asking if it is a bot.
export function replyingBot(members, text) {
  const active = members.filter(m => m.status === "active");
  const bots = active.filter(m => m.kind === "ai");
  const lower = text.toLowerCase();
  const named = bots.find(b => lower.includes(b.displayName.split(" ")[0].toLowerCase()));
  if (named || !bots.length) return named || null;
  return active.length - bots.length === 1 || ASKS_IF_BOT.test(text) ? pick(bots) : null;
}
