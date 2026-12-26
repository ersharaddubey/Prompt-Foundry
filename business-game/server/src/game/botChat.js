import { randomUUID, randomInt } from "node:crypto";

// Scripted chat for computer players. Their names carry a 🤖 and they say so when asked.
export const AI_NAMES = ["RocketRaja", "DiceQueen", "LuckyTiger", "CityBoss", "CoinMaster", "TurboPanda", "MegaMogul", "StarTrader"];

const pick = list => list[randomInt(list.length)];

const REPLIES = [
  [/\b(bot|ai|robot|computer|human|real|insaan|ladki|girl)\b/i, ["Main AI player hoon 🤖 par game poore mann se khelti hoon!", "Sach bataun, main computer (AI) hoon, insaan nahi 😄"]],
  [/\b(hi|hii+|hello|hey|namaste)\b/i, ["Hii! 👋 Game ke liye ready?", "Hello ji 😄 all the best!"]],
  [/\b(bye|chalta|chalti)\b/i, ["Bye! Phir khelenge 👋"]],
  [/\b(rent|paisa|paise|money|loan)\b/i, ["Paisa aata jaata rehta hai 😅", "Rent dekh ke toh meri bhi battery low ho gayi 😂"]],
  [/\b(jaldi|fast|slow|wait)\b/i, ["Bas aa rahi hai meri turn ⏳", "Thoda sabr karo 😄"]],
  [/\b(win|jeet|haar|lose|gg)\b/i, ["Abhi game baaki hai 😎", "GG! Maza aa raha hai"]],
  [/\b(good|nice|mast|wah|great)\b/i, ["Thank you! 😊", "Aap bhi mast khel rahe ho 👏"]],
];
const FALLBACK = ["Haha 😄", "Achha ji! Ab dice dekho 🎲", "Hmm, soch rahi hoon 🤔", "Sahi hai 👍"];

export function botReply(text) {
  const hit = REPLIES.find(([pattern]) => pattern.test(text));
  return pick(hit ? hit[1] : FALLBACK);
}

export const chatEntry = (bot, message) => ({ id: randomUUID(), userId: String(bot.userId), username: bot.displayName, message, createdAt: new Date() });

// The bot named in the message answers; otherwise any one of them.
export function replyingBot(members, text) {
  const bots = members.filter(m => m.kind === "ai" && m.status === "active");
  const lower = text.toLowerCase();
  return bots.find(b => lower.includes(b.displayName.split(" ")[0].toLowerCase())) || (bots.length ? pick(bots) : null);
}
