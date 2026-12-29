import "dotenv/config";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import express from "express";
import http from "node:http";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { fail } from "./game/errors.js";
import { connectDB } from "./config/db.js";
import authRoutes from "./routes/auth.js";
import roomRoutes from "./routes/rooms.js";
import gameRoutes from "./routes/game.js";
import Room from "./models/Room.js";
import { botReply, chatEntry, replyingBot } from "./game/botChat.js";
import inviteRoutes from "./routes/invite.js";
import User from "./models/User.js";
import { enforceTurnDeadline, currentPlayer } from "./game/engine.js";
import { aiRoll, aiFinish, aiWantsBuy } from "./game/ai.js";
import { saveRoom, startOnlineMatch } from "./services/roomService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.resolve(__dirname, "../../client/dist");

const app = express();
// Render (and most PaaS) sit behind a reverse proxy and set X-Forwarded-For.
// Without this, express-rate-limit throws ERR_ERL_UNEXPECTED_X_FORWARDED_FOR.
app.set("trust proxy", 1);

const server = http.createServer(app);
const configuredOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173,http://localhost:5174")
  .split(",").map(value => value.trim()).filter(Boolean);

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (configuredOrigins.includes(origin)) return true;
  if (process.env.RENDER_EXTERNAL_URL && origin === process.env.RENDER_EXTERNAL_URL) return true;
  if (process.env.PUBLIC_URL && origin === process.env.PUBLIC_URL) return true;
  if (process.env.NODE_ENV !== "production") {
    try {
      const url = new URL(origin);
      return ["localhost", "127.0.0.1"].includes(url.hostname) &&
        ["http:", "https:"].includes(url.protocol);
    } catch { return false; }
  }
  return false;
}

const corsOptions = {
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) return callback(null, true);
    return callback(fail("Origin is not allowed by CORS", 403));
  },
  credentials: true,
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "X-Request-ID"]
};
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(express.json({ limit: "1mb" }));
app.use("/api", rateLimit({ windowMs: 60000, max: 120 }));
app.get("/api/health", (_, res) => res.json({ ok: true, name: "city-empire-api" }));
app.use("/api/auth", authRoutes);
app.use("/api/rooms", roomRoutes);
app.use("/api/game", gameRoutes);
app.use("/join", inviteRoutes);
// Other games share this server when the main database is configured.
if (process.env.MONGODB_URI) {
  process.env.MAIN_AUTH_URL ||= process.env.MAIN_API_URL || "https://prompt-foundry-nine.vercel.app/api";
  const { default: gameApi } = await import("../../../appAdmin/server/gameApi.js");
  app.use("/api", gameApi);
}

if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST, { index: false, maxAge: "1h" }));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api") || req.path.startsWith("/socket.io")) return next();
    res.sendFile(path.join(CLIENT_DIST, "index.html"), (err) => {
      if (err) next();
    });
  });
}

app.use((err, req, res, next) => {
  console.error(err);
  const status = err.name === "ZodError" || err.name === "CastError" ? 400 : err.status || 500;
  const message = err.name === "CastError" ? "Invalid id" : status >= 500 ? "Server error" : err.message;
  res.status(status).json({ message });
});

const io = new Server(server, { cors: corsOptions });
app.set("io", io);
io.use((socket, next) => {
  try {
    socket.user = jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET);
    next();
  } catch { next(new Error("Invalid token")); }
});
io.on("connection", socket => {
  socket.on("room:join", async ({ roomId } = {}) => {
    try {
      const room = await Room.findById(roomId);
      if (!room || !room.members.some(m => String(m.userId) === socket.user.sub && m.status === "active"))
        return socket.emit("game:error", { message: "Not a member" });
      socket.join(String(roomId));
      socket.join("user:" + String(socket.user.sub));
      socket.emit("room:state", room);
    } catch (err) { socket.emit("game:error", { message: err.message }); }
  });

  socket.on("room:chat", async ({ roomId, message } = {}) => {
    try {
      const now = Date.now();
      if (socket.lastChatAt && now - socket.lastChatAt < 800)
        return socket.emit("game:error", { message: "Please slow down before sending another message." });
      const text = String(message || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
      if (!text || text.length > 280)
        return socket.emit("game:error", { message: "Chat messages must be between 1 and 280 characters." });
      const room = await Room.findById(roomId);
      if (!room || !room.members.some(m => String(m.userId) === socket.user.sub && m.status === "active"))
        return socket.emit("game:error", { message: "Not an active room member." });
      const user = await User.findById(socket.user.sub).select("username chatBanned");
      if (user?.chatBanned) return socket.emit("game:error", { message: "Chat is turned off for your account." });
      const entry = { id: randomUUID(), userId: socket.user.sub, username: user?.username || "Player", message: text, createdAt: new Date() };
      const expiresAt = new Date(Date.now() + Number(process.env.ROOM_TTL_DAYS || 30) * 86400000);
      const saved = await Room.updateOne(
        { _id: room._id, members: { $elemMatch: { userId: socket.user.sub, status: "active" } } },
        { $push: { chat: { $each: [entry], $slice: -100 } }, $set: { lastActivityAt: new Date(), expiresAt } }
      );
      if (saved.modifiedCount !== 1) return socket.emit("game:error", { message: "Room membership changed; reconnect before chatting." });
      socket.lastChatAt = now;
      io.to(String(roomId)).emit("room:chat", entry);
      const bot = replyingBot(room.members, text);
      if (bot) setTimeout(async () => {
        try {
          const answer = chatEntry(bot, botReply(text));
          const done = await Room.updateOne({ _id: room._id }, { $push: { chat: { $each: [answer], $slice: -100 } } });
          if (done.modifiedCount === 1) io.to(String(roomId)).emit("room:chat", answer);
        } catch (err) { console.error("bot reply failed", err.message); }
      }, 1500 + Math.random() * 2000);
    } catch (err) { socket.emit("game:error", { message: err.message }); }
  });

  socket.on("room:reaction", async ({ roomId, reaction } = {}) => {
    try {
      const now = Date.now();
      if (socket.lastReactionAt && now - socket.lastReactionAt < 500) return;
      const allowed = ["👏", "🔥", "🎲", "💰", "😮", "👍"];
      if (!allowed.includes(reaction)) return;
      const room = await Room.findById(roomId);
      if (!room || !room.members.some(m => String(m.userId) === socket.user.sub && m.status === "active")) return;
      const user = await User.findById(socket.user.sub).select("username");
      socket.lastReactionAt = now;
      io.to(String(roomId)).emit("room:reaction", { userId: socket.user.sub, username: user?.username || "Player", reaction, createdAt: new Date() });
    } catch (err) { socket.emit("game:error", { message: err.message }); }
  });
});

await connectDB();

function ensureAiFlags(room) {
  if (!room?.state?.players) return;
  const byId = new Map((room.members || []).map(m => [String(m.userId), m]));
  for (const p of room.state.players) {
    const m = byId.get(String(p.userId));
    if (m?.kind === "ai" || p.isAI) {
      p.isAI = true;
    }
  }
}

// A computer turn: roll after 1.5s, then choose and press Buy or Pass like a player would.
const AI_STEP_MS = { roll: 1500, choose: 1500, press: 1500 };
function playAiStep(state) {
  const bot = currentPlayer(state);
  const stage = !bot.hasRolled ? "roll" : state.aiPressFor === String(bot.userId) ? "press" : "choose";
  const key = bot.userId + ":" + stage;
  if (state.aiStep !== key) {
    state.aiStep = key;
    state.aiNextAt = Date.now() + AI_STEP_MS[stage];
    return true;
  }
  if (Date.now() < state.aiNextAt) return false;
  state.aiStep = null;
  const seen = { id: Date.now(), name: bot.name };
  if (stage === "roll") {
    state.aiPressFor = null;
    for (const e of aiRoll(state, bot.userId)) {
      if (e.type === "ai_roll") state.aiAction = { ...seen, press: "roll", dice: e.dice, tile: e.tile?.name || e.tile, paid: e.paid };
    }
  } else if (stage === "choose") {
    const tile = state.tiles[bot.position];
    state.aiWants = aiWantsBuy(state, bot.userId);
    state.aiPressFor = String(bot.userId);
    state.aiAction = { ...seen, press: state.aiWants ? "buy" : "pass", tile: tile.name, price: tile.price, forSale: !tile.ownerId && Boolean(tile.price) };
  } else {
    const events = aiFinish(state, bot.userId, state.aiWants);
    state.aiPressFor = null;
    const bought = events.find(e => e.type === "ai_purchase");
    state.aiAction = { ...seen, press: "done", tile: bought?.tile, price: bought?.price };
  }
  return true;
}

// Auto-advance timed-out human turns + run any AI that is currently on turn.
let sweeping = false;
setInterval(async () => {
  if (sweeping) return;
  sweeping = true;
  try {
    // 1) Deadline expired rooms
    const due = Room.find({ "state.phase": "playing", "state.turnDeadline": { $ne: null, $lte: new Date().toISOString() } }).cursor();
    for await (const room of due) {
      try {
        ensureAiFlags(room);
        if (enforceTurnDeadline(room.state)) {
          await saveRoom(room, "turn-timeout");
          io.to(String(room._id)).emit("room:state", room);
        }
      } catch (err) { console.error("turn timeout failed", String(room._id), err.message); }
    }
    // 2) Computer turns, one visible step at a time
    const active = Room.find({ "state.phase": "playing", status: "active", "members.kind": "ai" }).cursor();
    for await (const room of active) {
      try {
        ensureAiFlags(room);
        if (!currentPlayer(room.state)?.isAI || !playAiStep(room.state)) continue;
        await saveRoom(room, "ai-step");
        io.to(String(room._id)).emit("room:state", room);
      } catch (err) { console.error("ai step failed", String(room._id), err.message); }
    }
  } catch (err) {
    console.error("turn-deadline sweep failed", err.message);
  } finally {
    sweeping = false;
  }
}, 2000);

// Online search: after one minute start the match with whoever is there.
let filling = false;
setInterval(async () => {
  if (filling) return;
  filling = true;
  try {
    const open = [...io.sockets.adapter.rooms.keys()].filter(key => /^[a-f0-9]{24}$/i.test(key));
    const rooms = open.length ? await Room.find({ _id: { $in: open }, "state.phase": "waiting", mode: { $ne: "friends" } }) : [];
    for (const room of rooms) {
      if (Date.parse(room.state.matchUntil || 0) > Date.now()) continue;
      try {
        if (await startOnlineMatch(room)) io.to(String(room._id)).emit("room:state", room);
      } catch (err) { console.error("match start failed", String(room._id), err.message); }
    }
  } catch (err) {
    console.error("matchmaking check failed", err.message);
  } finally {
    filling = false;
  }
}, 2000);

server.listen(Number(process.env.PORT || 5000), () => {
  console.log("Prompt Foundry API ready");
  if (fs.existsSync(CLIENT_DIST)) console.log("Serving client from", CLIENT_DIST);
  else console.log("No client/dist — API only (run npm run build first for full merge)");
});
