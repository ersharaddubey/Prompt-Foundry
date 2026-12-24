import { Router } from "express";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Room from "../models/Room.js";
import ChatReport from "../models/ChatReport.js";
const r = Router();
// Single login: accounts live in the main Prompt Foundry app. The game only keeps game stats.
const MAIN_API = process.env.MAIN_API_URL || "https://prompt-foundry-nine.vercel.app/api";
const token = (u) => ({
  token: jwt.sign({ sub: u._id }, process.env.JWT_SECRET, { expiresIn: "30d" }),
  user: { id: u._id, username: u.username, email: u.email, avatar: u.avatar, rating: u.rating, gamesPlayed: u.gamesPlayed, gamesWon: u.gamesWon, achievements: u.achievements || [] },
});
async function mainApi(path, options = {}) {
  const res = await fetch(MAIN_API + path, { ...options, headers: { "Content-Type": "application/json", ...options.headers } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || "Login failed"), { status: res.status });
  return data;
}
const mainProfile = (mainToken) => mainApi("/auth/me", { headers: { Authorization: `Bearer ${mainToken}` } });

async function gameUser(main) {
  const mainUserId = String(main._id);
  const email = String(main.email).toLowerCase();
  const found = (await User.findOne({ mainUserId })) || (await User.findOne({ email, mainUserId: null }));
  const username = String(main.name || "Player").trim().slice(0, 24).padEnd(2, "_");
  if (!found) return User.create({ mainUserId, email, username });
  found.set({ mainUserId, email, username });
  return found.save();
}

// The Android app sends its existing login token here.
r.post("/app-login", async (req, res, next) => {
  try {
    res.json(token(await gameUser(await mainProfile(String(req.body?.token || "")))));
  } catch (e) { next(e); }
});
// Admin review of game chat reports, called by the main server.
function syncOnly(req, res, next) {
  const secret = process.env.GAME_SYNC_SECRET;
  if (!secret || req.headers["x-sync-secret"] !== secret) return res.status(403).json({ message: "Forbidden" });
  next();
}
r.get("/internal/reports", syncOnly, async (req, res, next) => {
  try {
    const reports = await ChatReport.find({ status: { $ne: "closed" } }).sort({ createdAt: -1 }).limit(200).lean();
    const users = await User.find({ _id: { $in: reports.map(x => x.userId) } }).select("email chatBanned").lean();
    const byId = new Map(users.map(u => [String(u._id), u]));
    res.json({ items: reports.map(x => ({ ...x, email: byId.get(x.userId)?.email || "", chatBanned: !!byId.get(x.userId)?.chatBanned })) });
  } catch (e) { next(e); }
});
r.post("/internal/reports/:id", syncOnly, async (req, res, next) => {
  try {
    const action = req.body?.action;
    if (!["dismiss", "remove", "ban"].includes(action)) return res.status(400).json({ message: "Invalid action" });
    const report = await ChatReport.findById(req.params.id);
    if (!report) return res.status(404).json({ message: "Report not found" });
    // Branched tables copy the chat, so remove the message from all of them.
    if (action !== "dismiss") await Room.updateMany({ "chat.id": report.messageId }, { $pull: { chat: { id: report.messageId } } });
    if (action === "ban") await User.updateOne({ _id: report.userId }, { chatBanned: true });
    await ChatReport.updateMany({ messageId: report.messageId }, { status: "closed" });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
// Called by the main server after an account is deleted (app, admin, web or email request).
r.delete("/internal/:mainUserId", async (req, res, next) => {
  try {
    const secret = process.env.GAME_SYNC_SECRET;
    if (!secret || req.headers["x-sync-secret"] !== secret) return res.status(403).json({ message: "Forbidden" });
    const email = String(req.body?.email || "").toLowerCase();
    await User.deleteMany({ $or: [{ mainUserId: req.params.mainUserId }, ...(email ? [{ email, mainUserId: null }] : [])] });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
// Called by the app before it deletes the main account.
r.delete("/app-account", async (req, res, next) => {
  try {
    const main = await mainProfile(String(req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
    await User.deleteMany({ $or: [{ mainUserId: String(main._id) }, { email: String(main.email).toLowerCase() }] });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
r.get("/me", async (req, res, next) => {
  try {
    const { auth } = await import("../middleware/auth.js");
    await auth(req, res, () =>
      res.json({
        id: req.user._id,
        username: req.user.username,
        email: req.user.email,
        rating: req.user.rating,
        gamesPlayed: req.user.gamesPlayed,
        gamesWon: req.user.gamesWon,
        achievements: req.user.achievements || [],
      })
    );
  } catch (e) { next(e); }
});
export default r;
