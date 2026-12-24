import { Router } from "express";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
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
// Web version: same email and password as the app.
for (const path of ["/login", "/register"]) {
  r.post(path, async (req, res, next) => {
    try {
      const { username, email, password } = req.body || {};
      const body = JSON.stringify({ name: username, email, password });
      res.json(token(await gameUser(await mainApi("/auth" + path, { method: "POST", body }))));
    } catch (e) { next(e); }
  });
}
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
