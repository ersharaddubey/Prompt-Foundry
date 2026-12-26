import { randomUUID, randomInt } from "node:crypto";

// Scripted chat for computer players. Their names carry a 🤖 and they say so when asked.
export const AI_NAMES = ["RocketRaja", "DiceQueen", "LuckyTiger", "CityBoss", "CoinMaster", "TurboPanda", "MegaMogul", "StarTrader"];

const pick = list => list[randomInt(list.length)];

const ASKS_IF_BOT = /\b(bot|ai|robot|computer|human|real|insaan|ladki|ladka|girl|boy)\b/i;

const REPLIES = [
  [ASKS_IF_BOT, ["Main AI player hoon 🤖, insaan nahi.", "Sach bataun, main computer (AI) player hoon 🤖"]],
  [/\b(hi|hii+|hello|hey|namaste)\b/i, ["Hii! 👋 Game ke liye ready?", "Hello ji 😄 all the best!"]],
  [/\b(bye|chalta|chalti)\b/i, ["Bye! Phir khelenge 👋"]],
  [/\b(rent|paisa|paise|money|loan)\b/i, ["Paisa aata jaata rehta hai 😅", "Rent dekh ke toh meri bhi battery low ho gayi 😂"]],
  [/\b(jaldi|fast|slow|wait)\b/i, ["Meri turn bas aane wali hai ⏳", "Thoda sabr karo 😄"]],
  [/\b(win|jeet|haar|lose|gg)\b/i, ["Abhi game baaki hai 😎", "GG! Maza aa raha hai"]],
  [/\b(good|nice|mast|wah|great)\b/i, ["Thank you! 😊", "Aapka game bhi mast hai 👏"]],
];
const FALLBACK = ["Haha 😄", "Achha ji! Ab dice dekho 🎲", "Hmm, sochne wali baat hai 🤔", "Sahi hai 👍"];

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
