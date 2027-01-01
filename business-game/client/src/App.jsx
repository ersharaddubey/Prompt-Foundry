import { useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { Auction, Cards, Trade } from "./Extras.jsx";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const SOCKET_URL = API.replace(/\/api\/?$/, "");
const COMPACT_QUERY = "(orientation: landscape) and (max-width: 1099px)";
const money = (n = 0) => new Intl.NumberFormat("en-US").format(n);
const tilePosition = (i) => {
  if (i === 0) return [11, 11];
  if (i <= 9) return [11, 11 - i];
  if (i === 10) return [11, 1];
  if (i <= 19) return [21 - i, 1];
  if (i === 20) return [1, 1];
  if (i <= 29) return [1, i - 19];
  if (i === 30) return [1, 11];
  return [i - 29, 11];
};

const TILE_ICONS = { start: "🏁", jail: "🔒", rest: "🏨", goToJail: "🚓", card: "❓", tax: "💸", transport: "🚆", utility: "💡" };
const shortName = (name = "") => name.replace(/\s/g, "").slice(0, 3).toUpperCase();

function MatchCountdown({ until }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  const end = Date.parse(until) || 0;
  const totalMs = 60000;
  const leftMs = Math.max(0, end - now);
  const left = Math.ceil(leftMs / 1000);
  const elapsed = Math.min(totalMs, Math.max(0, totalMs - leftMs));
  const pct = leftMs <= 0 ? 100 : Math.max(6, Math.min(100, Math.round((elapsed / totalMs) * 100)));
  const starting = leftMs <= 0;
  return (
    <div className="start-progress" role="timer" aria-live="polite">
      <p className="start-progress-label">{starting ? "Game is starting..." : `Server start · finding players... ${left}s`}</p>
      <b className="start-progress-pct">{pct}%</b>
      <div className="start-progress-track" aria-hidden="true">
        <div className={"start-progress-fill" + (starting ? " start-progress-pulse" : "")} style={{ width: pct + "%" }} />
      </div>
      <small className="start-progress-hint">{starting ? "Board ready · wait a moment" : "Online match will start soon"}</small>
    </div>
  );
}

// A computer player's turn in one line.
function AiAction({ a }) {
  const money = (n) => "$" + Number(n).toLocaleString("en-US");
  const text = a.press === "roll" ? `${a.dice.join(" + ")} → ${a.tile}${a.paid ? " · " + money(a.paid) + " paid" : ""}`
    : a.press === "done" ? (a.tile ? `${a.tile} bought ✅` : "bought nothing")
    : !a.forSale ? a.tile
    : a.press === "buy" ? `${a.tile} is buying` : `didn’t buy ${a.tile}`;
  return <small className="ai-action" role="status">{a.name}: {text}</small>;
}
export default function App() {
  const [appConfig, setAppConfig] = useState({
    theme: { primary: "#C9CED4", background: "#0E1114", cardSurface: "#1A1F24", textPrimary: "#F2F4F5", border: "#2F363E", muted: "#98A1AB" },
    copy: { appName: "Prompt Foundry" }, features: { businessGame: true },
    businessGame: { enabled: true, copy: {} }, maintenance: { enabled: false, message: "" }
  });
  useEffect(() => {
    let active = true;
    const base = import.meta.env.VITE_MAIN_API_URL || "https://prompt-foundry-nine.vercel.app/api";
    fetch(base.replace(/\\/$/, "") + "/app-config")
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("AppConfig unavailable")))
      .then((payload) => {
        if (!active || !payload?.config) return;
        const config = payload.config;
        setAppConfig((current) => ({
          ...current, ...config,
          theme: { ...current.theme, ...(config.theme || {}) },
          copy: { ...current.copy, ...(config.copy || {}) },
          features: { ...current.features, ...(config.features || {}) },
          businessGame: { ...current.businessGame, ...(config.businessGame || {}) },
          maintenance: { ...current.maintenance, ...(config.maintenance || {}) }
        }));
      }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const theme = appConfig.theme || {};
    const root = document.documentElement;
    root.style.setProperty("--pf-primary", theme.primary || "#C9CED4");
    root.style.setProperty("--pf-background", theme.background || "#0E1114");
    root.style.setProperty("--pf-surface", theme.cardSurface || "#1A1F24");
    root.style.setProperty("--pf-text", theme.textPrimary || "#F2F4F5");
    root.style.setProperty("--pf-border", theme.border || "#2F363E");
    root.style.setProperty("--pf-muted", theme.muted || "#98A1AB");
  }, [appConfig.theme]);
  const [token, setToken] = useState(localStorage.getItem("ce-token") || "");
  const [user, setUser] = useState(null);
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [board, setBoard] = useState("india");
  const matchLength = "classic";
  const [room, setRoom] = useState(null);
  const [roomCode, setRoomCode] = useState("");
  const [leaderboard, setLeaderboard] = useState([]);
  const [recentMatches, setRecentMatches] = useState([]);
  const [selected, setSelected] = useState(null);
  // auto-select landed tile when player has rolled so buy/actions show immediately
  useEffect(() => {
    if (!room?.state || !user) return;
    const players = room.state.players || [];
    const me = players.find(p => String(p.userId) === String(user._id || user.id));
    if (me?.hasRolled && typeof me.position === "number") setSelected(me.position);
  }, [room?.state?.turnIndex, room?.state?.players, user]);
  const [tradeTargetId, setTradeTargetId] = useState("");
  const [tradeGivePropertyId, setTradeGivePropertyId] = useState("");
  const [tradeTakePropertyId, setTradeTakePropertyId] = useState("");
  const [tradeGiveCash, setTradeGiveCash] = useState("0");
  const [tradeTakeCash, setTradeTakeCash] = useState("0");
  const [notice, setNotice] = useState("");
  const [ask, setAsk] = useState(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(t);
  }, [notice]);
  const [jailPopup, setJailPopup] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [blocked, setBlocked] = useState(() => { try { return [...JSON.parse(localStorage.getItem("ce-blocked") || "[]"), ...JSON.parse(localStorage.getItem("pf-blocked") || "[]")]; } catch { return []; } });
  const saveBlocked = (list) => { setBlocked(list); localStorage.setItem("ce-blocked", JSON.stringify(list)); localStorage.removeItem("pf-blocked"); };
  const reportMessage = (id) => api("/rooms/" + room._id + "/chat/" + id + "/report", { method: "POST" }).then(() => setNotice("Report submitted.")).catch((e) => setNotice(e.message));
  const [chatReactions, setChatReactions] = useState([]);
  const [chatOpen, setChatOpen] = useState(false);
  useEffect(() => {
    const feed = document.querySelector(".chat-dock .chat-feed");
    if (feed) feed.scrollTop = feed.scrollHeight;
  }, [chatMessages, chatOpen, room?._id]);
  const socketRef = useRef(null);
  const boardRef = useRef(null);
  const [busy, setBusy] = useState(false);
  // Rules pehle: jab tak padh kar accept na karein, create/join nahi dikhega. App mein native rules screen alag se hai.
  const [rulesRead, setRulesRead] = useState(() => { if (window.ReactNativeWebView) return true; try { return localStorage.getItem("ce-rules-read") === "1"; } catch { return false; } });
  const acceptRules = () => { try { localStorage.setItem("ce-rules-read", "1"); } catch {} setRulesRead(true); window.scrollTo(0, 0); };
  const [aiMoves, setAiMoves] = useState([]);
  useEffect(() => {
    if (!aiMoves.length) return undefined;
    const t = setTimeout(() => setAiMoves([]), 8000);
    return () => clearTimeout(t);
  }, [aiMoves]);
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 1100px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1100px)");
    const update = () => setWide(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  // Phones held sideways: full-screen board with the panels in a slide-in menu.
  const [compact, setCompact] = useState(() => window.matchMedia(COMPACT_QUERY).matches);
  const [menuOpen, setMenuOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(COMPACT_QUERY);
    const update = () => setCompact(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  // Bring the whole board into view when a table opens.
  useEffect(() => {
    if ((wide || compact) && room?._id) boardRef.current?.scrollIntoView({ block: "start" });
  }, [wide, compact, room?._id]);

  function clearSession() {
    localStorage.removeItem("ce-token");
    setToken("");
    setUser(null);
    setRoom(null);
  }

  async function fetchRetry(url, opts) {
    // Only retry what is safe to repeat: reads, and actions that carry an Idempotency-Key.
    const safe = !opts.method || opts.method === "GET" || opts.headers?.["Idempotency-Key"] || url.endsWith("/auth/app-login");
    for (let i = 0; ; i++) {
      try {
        const res = await fetch(url, opts);
        return res;
      } catch (err) {
        if (!safe || i >= 3) {
          const offline = typeof navigator !== "undefined" && navigator.onLine === false;
          throw new Error(offline
            ? "Internet is off. Turn on your connection and try again."
            : "Network not found / server slow. Try again in a while. If it keeps happening, restart the app.");
        }
        await new Promise((r) => setTimeout(r, 1200 * (i + 1)));
      }
    }
  }

  async function api(path, opts = {}) {
    const liveToken = localStorage.getItem("ce-token") || "";
    const res = await fetchRetry(API + path, {
      ...opts,
      headers: { "Content-Type": "application/json", ...(liveToken ? { Authorization: "Bearer " + liveToken } : {}), ...opts.headers }
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      clearSession();
      throw new Error(data.message || "Session expired. Please sign in again.");
    }
    if (!res.ok) throw new Error(data.message || "Request failed");
    return data;
  }

  useEffect(() => {
    if (!token) {
      setUser(null);
      return;
    }
    let cancelled = false;
    api("/auth/me")
      .then((profile) => { if (!cancelled) setUser(profile); })
      .catch((err) => {
        if (!cancelled) setNotice(err.message || "Session expired. Please sign in again.");
      });
    return () => { cancelled = true; };
  }, [token]);

  useEffect(() => {
    const inviteCode = window.__INVITE_ROOM || new URLSearchParams(window.location.search).get("room");
    if (inviteCode) setRoomCode(inviteCode.trim().toUpperCase().slice(0, 6));
  }, []);

  useEffect(() => {
    if (!token || !user) return;
    api("/game/leaderboard?limit=10").then(setLeaderboard).catch(() => setLeaderboard([]));
    api("/rooms/history?limit=10").then(setRecentMatches).catch(() => setRecentMatches([]));
  }, [token, user?.id]);

  useEffect(() => {
    setChatMessages(room?.chat || []);
    setChatReactions([]);
  }, [room?._id]);

  useEffect(() => {
    if (!room?._id || !token) return;
    const socket = io(SOCKET_URL, {
      auth: { token },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 8000,
      timeout: 15000
    });
    socketRef.current = socket;
    let chatInitialized = false;
    socket.on("connect", () => { chatInitialized = false; failures = 0; socket.emit("room:join", { roomId: room._id }); setNotice(""); });
    // Short drops reconnect by themselves. Game actions use HTTP, so do not cover the board for them.
    let failures = 0;
    socket.on("disconnect", (reason) => { if (reason === "io server disconnect") socket.connect(); });
    socket.on("connect_error", () => { if (++failures === 5) setNotice("Live updates stopped. Reconnecting…"); });
    socket.on("room:branch", (nextRoom) => { setRoom(nextRoom); setChatMessages(nextRoom.chat || []); });
    socket.on("room:state", (latest) => {
      if (String(latest?._id) === String(room._id)) { setRoom(latest); if (!chatInitialized) { setChatMessages(latest.chat || []); chatInitialized = true; } if (latest.state?.phase === "finished") { api("/auth/me").then(setUser).catch(() => {}); api("/game/leaderboard?limit=10").then(setLeaderboard).catch(() => {}); api("/rooms/history?limit=10").then(setRecentMatches).catch(() => {}); } }
    });
    socket.on("room:chat", (message) => setChatMessages(items => [...items.filter(item => item.id !== message.id), message].slice(-100)));
    socket.on("room:reaction", (reaction) => setChatReactions(items => [...items.slice(-5), reaction]));
    socket.on("game:error", (error) => setNotice(error?.message || "Live connection error"));
    return () => {
      socket.off("connect");
      socket.off("disconnect");
      socket.off("connect_error");
      socket.off("room:state");
      socket.off("room:branch");
      socket.off("game:error");
      socket.off("room:chat");
      socket.off("room:reaction");
      if (socketRef.current === socket) socketRef.current = null;
      socket.disconnect();
    };
  }, [room?._id, token]);

  function sendChat(e) {
    e.preventDefault();
    const message = chatInput.trim();
    if (!message || !room?._id) return;
    if (!socketRef.current?.connected) { setNotice("Live chat is reconnecting. Try again in a moment."); return; }
    socketRef.current.emit("room:chat", { roomId: room._id, message });
    setChatInput("");
  }

  function sendReaction(reaction) {
    if (socketRef.current?.connected && room?._id) socketRef.current.emit("room:reaction", { roomId: room._id, reaction });
  }

  async function run(fn, success) {
    setBusy(true);
    try { await fn(); if (success) setNotice(success); }
    catch (e) { setNotice(e.message); }
    finally { setBusy(false); }
  }

  async function auth(e) {
    e.preventDefault();
    await run(async () => {
      const res = await fetch((import.meta.env.VITE_MAIN_API_URL || "https://prompt-foundry-nine.vercel.app/api") + "/auth/" + mode, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: form.username, email: form.email, password: form.password }) });
      const main = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(main.message || "Login failed");
      const data = await api("/auth/app-login", { method: "POST", body: JSON.stringify({ token: main.token }) });
      localStorage.setItem("ce-token", data.token); setToken(data.token); setUser(data.user);
    });
  }

  async function createRoom(wanted) {
    const mode = typeof wanted === "string" ? wanted : room?.mode === "friends" ? "friends" : "online";
    await run(async () => { const r = await api("/rooms", { method: "POST", body: JSON.stringify({ board: room?.board || board, mode, matchLength }) }); setRoom(r); setSelected(null); setMenuOpen(false); }, "Your game board is ready.");
  }
  // Same dost, naya game. Akele insaan the to naya online match (computer players ke saath).
  async function rematch() {
    const humans = (room.members || []).filter(m => m.kind !== "ai").length;
    if (humans < 2) return createRoom("online");
    await run(async () => { const r = await api("/rooms/" + room._id + "/rematch", { method: "POST", body: "{}" }); setRoom(r); setSelected(null); setMenuOpen(false); }, "Rematch table ready.");
  }
  async function joinRoom() {
    await run(async () => { const r = await api("/rooms/" + roomCode.trim().toUpperCase() + "/join", { method: "POST", body: "{}" }); setRoom(r); setSelected(null); }, "Joined the city table.");
  }
  async function resume() {
    await run(async () => { const r = await api("/rooms/resume"); setRoom(r); setSelected(null); }, "Saved game loaded.");
  }

  async function copyRoomCode() {
    if (!room?.roomCode) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(room.roomCode);
      setNotice("Room code copied: " + room.roomCode);
    } catch {
      window.prompt("Copy this Prompt Foundry room code:", room.roomCode);
    }
  }

  async function shareRoom() {
    if (!room?.roomCode) return;
    const inviteUrl = new URL("/join/" + room.roomCode, window.location.origin);
    const shareData = { title: "Join my Prompt Foundry game", text: "Join my Prompt Foundry table with room code " + room.roomCode, url: inviteUrl.toString() };
    const inviteMessage = shareData.text + "\n" + shareData.url;
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: "share", text: inviteMessage }));
      return;
    }
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(inviteMessage);
        setNotice("Invite link copied. Send it to your friends.");
      } else {
        window.prompt("Copy this Prompt Foundry invite:", inviteMessage);
      }
    } catch (error) {
      if (error?.name !== "AbortError") window.prompt("Copy this Prompt Foundry invite:", inviteMessage);
    }
  }
  async function game(action, body = {}) {
    await run(async () => { const data = await api("/game/" + room._id + "/" + action, { method: "POST", body: JSON.stringify(body), headers: { "Idempotency-Key": crypto.randomUUID() } }); setRoom(data.room); setAiMoves((data.aiEvents || []).filter((e) => e.type === "ai_roll")); if (data.result?.jail) setJailPopup(data.result.jail); if (data.result?.card) window.ceCard(data.result.card); if (data.result?.rent && !data.result.duplicate) window.ceRent(data.result.rent); if (action === "debt/settle" && !data.result?.duplicate) setNotice("Paid - money sent to the owner"); if (action === "purchase" && !data.result?.duplicate) setNotice("Property bought - cash spent"); if (data.room?.state?.phase === "finished") { api("/auth/me").then(setUser).catch(() => {}); api("/game/leaderboard?limit=10").then(setLeaderboard).catch(() => {}); api("/rooms/history?limit=10").then(setRecentMatches).catch(() => {}); } if (data.result?.duplicate) setNotice("This action was already applied."); else if (action === "roll" && data.result?.dice) { const rentBit = data.result?.rent ? " · Rent due $" + Number(data.result.rent.amount||0).toLocaleString("en-US") + (data.result.rent.toName ? " to " + data.result.rent.toName : "") : ""; setNotice("Dice: " + data.result.dice.join(" + ") + " · " + data.result.tile + rentBit); if (typeof data.result.position === "number") setSelected(data.result.position); else setSelected(null); } else if (action !== "roll") { setSelected(null); } });
  }
  async function quit() {
    await run(async () => { const d = await api("/rooms/" + room._id + "/quit", { method: "POST", body: "{}" }); setRoom(null); setSelected(null); setMenuOpen(false); }, "You left the table.");
  }

  function toLobby() {
    setRoom(null);
    setSelected(null);
    setMenuOpen(false);
  }
  function confirmLeave() {
    setAsk({ title: "Leave table?", text: playing ? "Leaving counts as a loss and your properties go back to the bank." : "You will leave this table.", yes: "Leave", run: quit });
  }
  function confirmBankruptcy() {
    setAsk({ title: "Declare bankruptcy?", text: "You are out of the match and lose all your properties. This cannot be undone.", yes: "Bankruptcy", run: () => game("bankruptcy") });
  }
  function confirmSell(tile) {
    setAsk({ title: "Sell " + tile.name + "?", text: "The bank pays you $" + money(sellValue(tile)) + ".", yes: "Sell", run: () => game("sell", { tileId: tile.id }) });
  }

  async function respondTrade(tradeId, accept) {
    await run(async () => {
      const data = await api("/game/" + room._id + "/trade/" + tradeId + "/respond", {
        method: "POST",
        body: JSON.stringify({ accept }),
        headers: { "Idempotency-Key": crypto.randomUUID() }
      });
      setRoom(data.room);
    }, accept ? "Trade accepted." : "Trade declined.");
  }

  const players = room?.state?.players || [];
  // Must match server currentPlayer(): only non-bankrupt players, turnIndex into that list.
  // Also re-derive isAI from members so a lost flag never hides the computer's turn.
  const membersById = useMemo(() => {
    const map = new Map();
    for (const m of room?.members || []) map.set(String(m.userId), m);
    return map;
  }, [room?.members]);
  const alivePlayers = useMemo(() => {
    return players.filter(p => !p.bankrupt).map(p => {
      const m = membersById.get(String(p.userId));
      if (m?.kind === "ai" || p.isAI) return { ...p, isAI: true };
      return p;
    });
  }, [players, membersById]);
  const current = alivePlayers.length ? alivePlayers[(room?.state?.turnIndex || 0) % alivePlayers.length] : null;
  const me = players.find(p => String(p.userId) === String(user?._id || user?.id));
  const selectedTile = selected == null ? null : room?.state?.tiles?.find(t => t.position === selected);
  const owned = useMemo(() => room?.state?.tiles?.filter(t => t.ownerId && players.some(p => p.userId === t.ownerId)) || [], [room, players]);
  // Token ek-ek tile chalta hai; dice se bada jump (jail, card) seedha hota hai.
  const [walk, setWalk] = useState({ room: null, pos: {} });
  const targetKey = players.map(p => p.userId + ":" + p.position).join();
  useEffect(() => {
    const id = room?._id, size = room?.state?.tiles?.length || 40;
    const goal = Object.fromEntries(players.map(p => [p.userId, p.position]));
    setWalk(w => w.room === id ? w : { room: id, pos: goal });
    const timer = setInterval(() => setWalk(w => {
      let moved = false;
      const pos = {};
      for (const [user, to] of Object.entries(goal)) {
        const from = w.pos[user] ?? to;
        const left = (to - from + size) % size;
        pos[user] = left > 12 || !left ? to : (from + 1) % size;
        if (pos[user] !== from) moved = true;
      }
      if (!moved) { clearInterval(timer); return w; }
      return { room: id, pos };
    }), 180);
    return () => clearInterval(timer);
  }, [room?._id, targetKey]);
  const [cardAt, setCardAt] = useState(null);
  const [tutorial, setTutorial] = useState(() => localStorage.getItem("ce-tutorial-done") ? 0 : 1);
  const closeTutorial = () => { localStorage.setItem("ce-tutorial-done", "1"); setTutorial(0); };
  const myTurn = room?.state?.phase === "playing" && current && me && String(current.userId) === String(me.userId);
  const computerTurn = room?.state?.phase === "playing" && current?.isAI;
  const tileOwner = (tile) => players.find(p => String(p.userId) === String(tile.ownerId));
  // Same amounts as the server (engine.js).
  const sellValue = (tile) => Math.floor((tile.price || 0) / 2) + (tile.level || 0) * 1000;
  const forceSell = me?.loanOffer?.type === "force-sell" && me.loans >= 50000 ? me.loanOffer : null;
  const rollNow = () => forceSell
    ? setAsk({ title: "Bank will sell " + forceSell.tileName, text: "Your loan is $50,000 or more. Rolling now sells this property. Repay some loan first to keep it.", yes: "Roll anyway", run: () => game("roll") })
    : game("roll");
  // Ads are native views in the Android app; the web build has no listener and shows none.
  const tellApp = (message) => window.ReactNativeWebView?.postMessage(JSON.stringify(message));
  // App me menu 3-line button ke neeche khulta hai, taaki button dhake nahi.
  const menuPos = () => {
    const r = window.ReactNativeWebView && document.querySelector(".board-center")?.getBoundingClientRect();
    return r ? { top: r.y + 44, right: window.innerWidth - r.right + 4, maxHeight: window.innerHeight - r.y - 52 } : undefined;
  };
  const waiting = room?.state?.phase === "waiting";
  const wonRoom = room?.state?.phase === "finished" && user && String(room.state.winnerId) === String(user._id || user.id) ? room._id : "";
  useEffect(() => { if (wonRoom) tellApp({ type: "won", roomId: wonRoom }); }, [wonRoom]);
  useEffect(() => {
    tellApp({ type: "waiting-ad", on: !!waiting });
  }, [waiting]);
  const seenLap = useRef({});
  useEffect(() => {
    if (!room?._id || !me) return;
    const laps = me.loans > 0 ? me.loanLaps || 0 : 0;
    const seen = seenLap.current;
    if (seen.room === room._id && laps > seen.laps && laps >= 2) tellApp({ type: "loan-ad", on: true });
    if (!laps) tellApp({ type: "loan-ad", on: false });
    seenLap.current = { room: room._id, laps };
  }, [room?._id, me?.loans, me?.loanLaps]);
  useEffect(() => {
    if (!room) tellApp({ type: "loan-ad", on: false });
  }, [!room]);
  const finished = room?.state?.phase === "finished";
  const playing = room?.state?.phase === "playing";
  const seatsOpen = !finished && players.length < 4;

  // App ko batao kaunsi screen hai, taaki wo ads aur corner info board ke bahar dikhaye.
  const turnText = !room ? "" : playing ? (myTurn ? "YOUR TURN" : (current?.name ? current.name + "'s turn" : "")) : "";
  const cashText = room && me ? "$" + money(me.cash || 0) : "";
  useEffect(() => {
    tellApp({ type: "screen", inGame: !!room, turn: turnText, cash: cashText });
  }, [!!room, turnText, cashText]);

  // Board ke beech ki jagah app ko batao. Popup ya drawer upar ho to ads chhupane ke liye open = false.
  useEffect(() => {
    if (!room || !window.ReactNativeWebView) return;
    let last = "";
    const report = () => {
      const center = document.querySelector(".board-center");
      if (!center) return;
      const r = center.getBoundingClientRect();
      const menu = !!document.querySelector(".header-menu-dropdown");
      const open = menu || [0.125, 0.875].every(f => center.contains(document.elementFromPoint(r.x + r.width * f, r.y + r.height * 0.55)));
      const zone = { type: "zone", x: r.x, y: r.y, w: r.width, h: r.height, open, menu };
      const next = JSON.stringify(zone);
      if (next !== last) { last = next; tellApp(zone); }
    };
    const id = setInterval(report, 300);
    return () => clearInterval(id);
  }, [!!room]);

  // Turn timer. With a debt you cannot pay, the server waits 90s more before selling.
  const deadline = room?.state?.phase === "playing" && current && !current.isAI ? Date.parse(room.state.turnDeadline || "") : NaN;
  const shortOfCash = current?.pendingDebt && current.cash < current.pendingDebt.amount;
  const secondsLeft = Number.isFinite(deadline) ? Math.max(0, Math.ceil((deadline + (shortOfCash ? 90000 : 0) - now) / 1000)) : null;
  useEffect(() => {
    if (myTurn && secondsLeft === 0) setNotice("Time is up. Your turn is passing automatically.");
  }, [myTurn, secondsLeft === 0]);

  if (appConfig.maintenance?.enabled) return <main className="auth"><section className="auth-card"><div className="brand-mark">PF</div><p className="eyebrow">PROMPT FOUNDRY</p><h1>We’ll be <span>back soon.</span></h1><p className="muted">{appConfig.maintenance.message || "The app is temporarily under maintenance. Please try again shortly."}</p></section></main>;
  if (appConfig.features?.businessGame === false || appConfig.businessGame?.enabled === false) return <main className="auth"><section className="auth-card"><div className="brand-mark">PF</div><p className="eyebrow">PROMPT FOUNDRY</p><h1>Game <span>unavailable.</span></h1><p className="muted">{appConfig.businessGame?.copy?.disabledMessage || "Business Game is temporarily unavailable."}</p></section></main>;

  if (!token || !user) return <main className="auth"><section className="auth-card"><div className="brand-mark">PF</div><p className="eyebrow">YOUR CITY. YOUR EMPIRE.</p><h1>Build a legacy<br/><span>that lasts.</span></h1><p className="muted">Buy cities, grow businesses and build your empire with up to four players.</p><form onSubmit={auth}>{mode === "register" && <input placeholder="Player name" required value={form.username} onChange={e => setForm({ ...form, username: e.target.value })}/>}<input type="email" placeholder="Email address" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}/><input type="password" placeholder="Password (8+ characters)" required value={form.password} onChange={e => setForm({ ...form, password: e.target.value })}/><button className="primary" disabled={busy}>{mode === "login" ? "Enter the empire" : "Create account"}</button></form><button className="text-button" onClick={() => setMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "New player? Create account" : "Already registered? Sign in"}</button>{notice && <p className="notice">{notice}</p>}</section></main>;

  // Wide screens show these panels inside the board, small screens below it.
  const sidebar = room ? (
        <aside className="game-sidebar">
          <section className="panel balance-panel">
            <div className="bank-total">
              <span className="bank-label">YOUR BALANCE</span>
              <b>${money(me?.cash || 0)}</b>
            </div>
            <div className="bank-stats">
              <div className="bank-row"><span>💵 Loans</span><b>{money(me?.loans || 0)}</b></div>
              <div className="bank-row"><span>🏠 Properties</span><b>{owned?.length || 0}</b></div>
            </div>
            
          </section>
          <section className="panel menu-panel">
            <div className="section-head"><h3>Menu</h3></div>
            <div className="tool-actions" style={{flexDirection:"column", gap:6}}>
              <button className="secondary" onClick={copyRoomCode}>Copy room code</button>
              <button className="secondary" onClick={shareRoom}>Share invite</button>
              <button className="secondary" onClick={() => setMenuOpen(false) || toLobby()}>Lobby</button>
              <button className="danger" onClick={confirmLeave}>Leave table</button>
            </div>
          </section>
          <section className="panel action-panel"><div className="section-head"><h3>⚡ Actions</h3></div>{me && !finished && <><Cards me={me} myTurn={myTurn} busy={busy} game={game}/><Trade room={room} me={me} players={players} busy={busy} game={game} respond={respondTrade}/></>}{selectedTile ? <><p className="muted">{selectedTile.name} · {selectedTile.type}</p>{selectedTile.ownerId && <p className="owner-note">Owned by {tileOwner(selectedTile)?.name || "Player"}</p>}<div className="tool-actions">{myTurn && selectedTile.purchaseAvailable !== false && !selectedTile.ownerId && ["property","transport","utility"].includes(selectedTile.type) && me?.position === selected && <button className="primary" disabled={busy} onClick={() => game("purchase", { tileId: selectedTile.id })}>Buy ${money(selectedTile.price)}</button>}{myTurn && selectedTile.ownerId === me?.userId && selectedTile.mortgaged && <button className="secondary" disabled={busy} onClick={() => game("redeem", { tileId: selectedTile.id })}>Redeem ${money(Math.floor(selectedTile.price / 2 * 1.1))}</button>}{myTurn && selectedTile.ownerId === me?.userId && selectedTile.type === "property" && <button className="secondary" disabled={busy} onClick={() => game("business", { tileId: selectedTile.id, businessType: "house" })}>Build $2,000</button>}{playing && selectedTile.ownerId === me?.userId && !selectedTile.mortgaged && <button className="secondary" disabled={busy} onClick={() => confirmSell(selectedTile)}>Sell ${money(sellValue(selectedTile))}</button>}{myTurn && selectedTile.ownerId === me?.userId && !selectedTile.level && !selectedTile.mortgaged && <button className="secondary" disabled={busy} onClick={() => game("mortgage", { tileId: selectedTile.id })}>Mortgage +${money(Math.floor(selectedTile.price / 2))}</button>}</div></> : <p className="muted">Select a tile on the board.</p>}{playing && me?.pendingDebt && <div className="debt-panel"><p className="eyebrow">MONEY GOING OUT</p><p className="muted">${money(me.pendingDebt.amount)} to {players.find(p => String(p.userId) === String(me.pendingDebt.to))?.name || "owner"}</p><p className="muted">This money leaves your balance and goes to them. Short? Sell/mortgage a property or take a loan, then Pay now.</p><div className="tool-actions"><button className="primary" disabled={busy} onClick={() => game("debt/settle")}>Pay ${money(me.pendingDebt.amount)} now</button><button className="danger" disabled={busy} onClick={confirmBankruptcy}>Bankruptcy</button></div></div>}<div className="tool-actions" style={{marginTop:12}}>{playing && <button className="secondary" disabled={busy} onClick={() => setAsk({ title: "Loan $10,000?", text: "The bank charges 5% interest after every round.", yes: "Take loan", run: () => game("loan", { amount: 10000 }) })}>Loan 10k</button>}{playing && me?.loans > 0 && <button className="primary" disabled={busy || me.cash <= 0} onClick={() => game("loan/repay", { amount: me.loans })}>Pay loan now ${money(me.loans)}</button>}{finished ? <button className="primary" onClick={toLobby}>🏠 Lobby</button> : <button className="danger" disabled={busy} onClick={confirmLeave}>Leave Table</button>}</div></section>
        </aside>
  ) : null;

  const rulesSection = (
      <section className="panel rules-strip lobby-rules">
        <div><p className="eyebrow">BEFORE YOU PLAY</p><h2>Game rules</h2></div>
        <div className="how-to-play-4">
          <div className="htp-step"><span>1</span><b>Roll dice</b><small>Tap Roll on your turn — your token moves forward</small></div>
          <div className="htp-step"><span>2</span><b>Buy cities</b><small>Buy an empty city — the color arrow shows who owns it</small></div>
          <div className="htp-step"><span>3</span><b>Collect rent</b><small>You get rent when others land on your city</small></div>
          <div className="htp-step"><span>4</span><b>Loan / Bank</b><small>Low on cash? Take Loan 10k, or mortgage/sell</small></div>
        </div>
        <div className="rules-grid">
          <div className="rules-card chance-card">
            <p className="cc-title">CHANCE</p>
            <ol>
              <li>Advance to Start</li>
              <li>Pay $1,000</li>
              <li>Move forward 3 spaces</li>
              <li>Get out of Jail free</li>
              <li>Bank pays you $1,500</li>
            </ol>
          </div>
          <div className="rules-card community-card">
            <p className="cc-title">COMMUNITY CHEST</p>
            <ol>
              <li>Advance to nearest Railway</li>
              <li>Get $1,000</li>
              <li>Collect $2,000</li>
              <li>Pay $1,000</li>
              <li>Win a free property</li>
            </ol>
          </div>
          <div className="rules-card loan-card">
            <p className="cc-title">HOW TO USE LOAN</p>
            <ol>
              <li>Low on cash? Tap <b>Loan 10k</b> in Actions — $10,000 is added to your account</li>
              <li>At the end of each round the bank charges <b>5% interest</b> on loans (auto)</li>
              <li>Interest you can’t pay in cash is added to the loan — repay quickly</li>
              <li>You can borrow up to $50,000 in total</li>
              <li>Reach START with a $50,000+ loan → you must sell, or the bank sells your most expensive property</li>
            </ol>
          </div>
          <div className="rules-card bank-card">
            <p className="cc-title">WHAT THE BANK DOES</p>
            <ol>
              <li>Select a property and <b>Mortgage</b> it → get half its price in cash; it earns no rent</li>
              <li>Later use <b>Redeem</b> to reopen it — pay half the price + 10% interest</li>
              <li>The bank pays a $2,000 salary each time you pass START</li>
              <li>Can’t pay loan or rent? Try mortgaging or selling first</li>
              <li>If that isn’t enough, <b>Bankruptcy</b> — all your property goes to the bank</li>
            </ol>
          </div>
        </div>
      </section>
  );

  return <main className={"app-shell" + (room ? " in-game" : "")} data-app-config-version={appConfig.version || 0}>
    <header className="topbar">
      {!room ? (
        <div className="brand"><div className="brand-mark small">PF</div><div><b>PROMPT FOUNDRY</b><small>PLAY SMART. BUILD BIG.</small></div></div>
      ) : (
        <div className="brand brand-slim"><div className="brand-mark small">PF</div></div>
      )}
      <div className="top-user">
        {room && me ? (
          <div className="top-game-meta">
            <span className={"turn-pill " + (myTurn ? "active" : "")}>{myTurn ? "YOUR TURN" : (current?.name ? current.name + "'s turn" : "…")}</span>
            <span className="cash-pill">${money(me.cash || 0)}</span>
          </div>
        ) : null}
        {!room && <><span className="online-dot"/>{user.username || "Player"}<button className="text-button" onClick={() => clearSession()}>Sign out</button></>}
        {room && (
          <div className="header-menu-wrap">
            <button type="button" className="header-menu-btn secondary" aria-label="Menu" aria-expanded={headerMenuOpen} onClick={() => setHeaderMenuOpen(o => !o)}>☰</button>
            {headerMenuOpen && (
              <div className="header-menu-dropdown" role="menu" style={menuPos()}>
                <button type="button" className="menu-close" aria-label="Close menu" onClick={() => setHeaderMenuOpen(false)}>✕ Close</button>
                <div className="header-menu-meta">{room.board === "india" ? "🇮🇳 India" : "🌍 World"} · {room.roomCode} · {players.length}/4</div>
                <button type="button" onClick={() => { copyRoomCode(); setHeaderMenuOpen(false); }}>📋 Copy room code</button>
                <button type="button" onClick={() => { shareRoom(); setHeaderMenuOpen(false); }}>🔗 Share invite</button>
                {compact && <button type="button" onClick={() => { setHeaderMenuOpen(false); setMenuOpen(true); }}>📊 Game panels</button>}
                <button type="button" onClick={() => { setHeaderMenuOpen(false); toLobby(); }}>🏠 Lobby</button>
                <button type="button" className="danger-text" onClick={() => { setHeaderMenuOpen(false); confirmLeave(); }}>Leave table</button>
                <button type="button" onClick={() => { setHeaderMenuOpen(false); clearSession(); }}>Sign out</button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>

    {!room ? !rulesRead ? <>
      {rulesSection}
      <button className="primary wide" onClick={acceptRules}>I’ve read all the rules, continue</button>
    </> : <>
      <section className="lobby-grid"><div className="panel lobby-primary"><p className="eyebrow">NEW GAME</p><h2>Choose your board</h2><div className="board-choice"><button className={board === "india" ? "chosen" : ""} onClick={() => setBoard("india")}>🇮🇳 India Empire</button><button className={board === "world" ? "chosen" : ""} onClick={() => setBoard("world")}>🌍 World Empire</button></div><button className="primary wide" disabled={busy} onClick={() => createRoom("online")}>🌐 Play with online</button><button className="primary wide" disabled={busy} onClick={() => createRoom("friends")}>👥 Team: share and play</button><button className="secondary wide" disabled={busy} onClick={resume}>↻ Continue saved game</button></div>
      <div className="panel join-panel lobby-primary"><p className="eyebrow">PLAY WITH FRIENDS</p><h2>Join a table</h2><p className="muted">Enter the 6-character room code shared by the host.</p><input maxLength={6} placeholder="ROOM CODE" value={roomCode} onChange={e => setRoomCode(e.target.value.toUpperCase())}/><button className="secondary wide" disabled={busy || roomCode.trim().length < 6} onClick={joinRoom}>Join game →</button></div></section>
      {rulesSection}
    </> : <>
      {room.state.phase === "finished" && <section className="panel final-standings"><p className="eyebrow">MATCH COMPLETE</p><h2>{players.find(p => p.userId === room.state.winnerId)?.name || "Winner"} takes the empire</h2>{(room.state.finalStandings || players.filter(p => !p.bankrupt).map(p => ({ userId:p.userId, name:p.name, netWorth:p.cash-(p.loans||0)+p.properties.reduce((sum,id)=>{const tile=room.state.tiles.find(t=>t.id===id);return sum+(tile?.mortgaged?Math.ceil((tile.price||0)/2):(tile?.price||0)*(1+(tile?.level||0)*0.5));},0)})).sort((a,b)=>b.netWorth-a.netWorth)).map((p,i)=><div className="player-row" key={p.userId}><b>#{p.rank || i+1} · {p.name}</b><strong>${money(p.netWorth)}</strong></div>)}<div className="end-actions"><button className="primary" disabled={busy} onClick={rematch}>{room.state.rematchCode ? "🔁 Join rematch" : "🔁 Rematch"}</button><button className="secondary" disabled={busy} onClick={createRoom}>New game</button><button className="secondary" onClick={toLobby}>🏠 Lobby</button></div></section>}
      {me && !finished && <Auction room={room} me={me} players={players} myTurn={myTurn} busy={busy} game={game}/>}
      <section className="game-layout" ref={boardRef}>
        <div className="board-wrap"><div className="board-grid">{room.state.tiles.map((tile, i) => { const [row, col] = tilePosition(i); const owner = tileOwner(tile); const activeHere = players.filter(p => (walk.pos[p.userId] ?? p.position) === i); return <button key={tile.id} className={"tile tile-" + tile.type + (selected === i ? " selected" : "") + (owner ? " owned" : "") + (tile.mortgaged ? " mortgaged" : "") + ((row === 1 || row === 11) && col > 1 && col < 11 ? " tile-upright" : "")} style={{ gridRow: row, gridColumn: col }} data-owner={owner ? players.findIndex(p => String(p.userId) === String(owner.userId)) % 4 : undefined} title={tile.name} aria-label={tile.mortgaged ? tile.name + ", mortgaged" : tile.name} onClick={() => { setSelected(i); setCardAt(i); }}><span className="tile-index">{String(i + 1).padStart(2, "0")}</span><span className="tile-short" aria-hidden="true">{TILE_ICONS[tile.type] || shortName(tile.name)}</span>{TILE_ICONS[tile.type] && <span className="tile-icon" aria-hidden="true">{TILE_ICONS[tile.type]}</span>}<b>{tile.name}</b>{tile.price ? <small>${money(tile.price)}</small> : tile.amount ? <small>Pay ${money(tile.amount)}</small> : null}{owner && <span className={"owner-arrow token-" + (players.findIndex(p => String(p.userId) === String(owner.userId)) % 4)} title={owner.name} aria-label={"Owned by " + owner.name}>&#9654;</span>}{tile.level > 0 && <i>LV {tile.level}</i>}{tile.mortgaged && <span className="mortgage-tag">M</span>}{activeHere.length > 0 && <span className="tokens">{activeHere.map(p => { const seat = players.findIndex(x => String(x.userId) === String(p.userId)); return <span key={p.userId} title={p.name} className={"token token-" + (seat % 4)} data-seat={seat}>{p.name.slice(0, 1).toUpperCase()}</span>; })}</span>}</button>; })}<div className="board-center">
              {wide && sidebar}
              
              <div className="center-cards-row">
                <div className="center-logo-block">
                  {room.state.phase === "waiting" && (
                    <>
                      <div className="crown-icon">👑</div>
                      <div className="center-brand">PROMPT <span>FOUNDRY</span></div>
                      <p className="center-sub">{room.board === "india" ? "INDIA" : "WORLD"} · {room.roomCode}</p>
                    </>
                  )}
                  <div className="dice-display" key={`${room.state.round || 1}-${room.state.turnIndex || 0}-${((room.state.lastDice || room.state.dice) || []).join("-")}`} aria-label={(room.state.lastDice || room.state.dice) ? `Dice: ${(room.state.lastDice || room.state.dice).join(" and ")}` : "Dice ready"}>
                    {(((room.state.lastDice || room.state.dice) && (room.state.lastDice || room.state.dice)[0]) ? (room.state.lastDice || room.state.dice) : [null, null]).map((value, index) => (
                      <span className={"dice-face" + (value ? " show" : " idle")} data-value={value || 0} key={index} aria-hidden="true"><i/><i/><i/><i/><i/><i/><i/></span>
                    ))}
                  </div>
                  {room.state.phase !== "waiting" && (
                  <div className="match-progress">
                    <div className="match-progress-top"><span>Round {room.state.round || 1}</span></div>
                  </div>
                )}
                  <div className="center-turn">
                    <b role="status">{room.state.phase === "finished" ? "Final standings" : room.state.phase === "waiting" ? "Waiting…" : myTurn ? "🎯 Your turn" : computerTurn ? `${current?.name || "AI"}'s turn` : `${current?.name || "Player"}'s turn`}</b>
                    {room.state.phase === "waiting" && (room.mode === "friends"
                      ? <><small>Code <b>{room.roomCode}</b> — share with friends</small><button className="primary" onClick={shareRoom}>🔗 Share</button></>
                      : <MatchCountdown until={room.state.matchUntil} />)}
                    {room.state.aiAction && !finished && <AiAction key={room.state.aiAction.id} a={room.state.aiAction} />}
                    {secondsLeft !== null && !computerTurn && <small className={"turn-timer" + (secondsLeft <= 10 ? " urgent" : "")} role="timer">⏱ {secondsLeft}s</small>}
                  </div>
                  {forceSell && !finished && <p className="force-sell" role="alert">⚠ Your next roll sells {forceSell.tileName}. Repay loan to keep it.</p>}
                  {finished && <div className="end-actions"><button className="primary" disabled={busy} onClick={rematch}>{room.state.rematchCode ? "🔁 Join rematch" : "🔁 Rematch"}</button><button className="secondary" disabled={busy} onClick={createRoom}>New game</button><button className="secondary" onClick={toLobby}>🏠 Lobby</button></div>}
                  {myTurn && room.state.phase === "playing" && !me?.hasRolled && !me?.pendingDebt && <button className="primary roll-button" disabled={busy} onClick={rollNow}>Roll dice</button>}
                  {myTurn && me?.hasRolled && !me?.pendingDebt && <button className="secondary roll-button" disabled={busy} onClick={() => game("end-turn")}>End Turn</button>}
                  {myTurn && me?.pendingDebt && <button className="primary roll-button" disabled={busy || me.cash < me.pendingDebt.amount} onClick={() => game("debt/settle")}>Pay now ${money(me.pendingDebt.amount)}</button>}
                  {room.state.phase !== "waiting" && <div className="hisaab">
                    <div className="hisaab-players">{players.map(p => <div className="player-row" key={p.userId}><b>{p.name}</b><small>${money(p.cash)}</small></div>)}</div>
                    <ul aria-label="Who paid whom" aria-live="polite">
                      {(room.state.ledger || []).slice(-3).reverse().map(e => { const who = (id) => !id ? "Bank" : String(id) === String(me?.userId) ? "You" : players.find(p => String(p.userId) === id)?.name || "Player"; return <li key={e.n}><b>{who(e.from)} → {who(e.to)}</b> ${money(e.amount)} · {e.what}</li>; })}
                      {!room.state.ledger?.length && <li>No transactions yet</li>}
                    </ul>
                    <div className="hisaab-mine"><b>My property:</b>{owned.filter(t => t.ownerId === me?.userId).map(t => <button key={t.id} type="button" onClick={() => { setSelected(t.position); setCardAt(t.position); }}>{t.name}</button>)}{!owned.some(t => t.ownerId === me?.userId) && <span>none yet</span>}</div>
                  </div>}
                  {compact && <div className="compact-actions">
                    {(() => { const here = room.state.tiles[me?.position ?? -1]; return myTurn && room.state.phase === "playing" && here && !here.ownerId && here.purchaseAvailable !== false && ["property","transport","utility"].includes(here.type) ? <button className="primary" disabled={busy} onClick={() => game("purchase", { tileId: here.id })}>Buy {here.name} ${money(here.price)}</button> : null; })()}
                    <button className="secondary" onClick={() => setMenuOpen(true)}>☰ Menu</button>
                  </div>}
                </div>
              </div>
            </div></div></div>

        {!wide && !compact && sidebar}
        {compact && menuOpen && <div className="drawer-backdrop" onClick={() => setMenuOpen(false)}><div className="drawer" onClick={e => e.stopPropagation()}><button className="secondary" onClick={() => setMenuOpen(false)}>✕ Close</button>{sidebar}</div></div>}
      </section>
      <div className={chatOpen ? "chat-dock open" : "chat-dock"}><section className="panel chat-panel"><div className="section-head"><div><p className="eyebrow">LIVE ROOM CHAT</p><h3>Talk with the table</h3></div><span className="seat-count">{chatMessages.length}/100</span></div><div className="chat-feed">{chatMessages.length ? chatMessages.filter(m=>!blocked.includes(String(m.userId))).slice(-30).map(message=><div className={String(message.userId)===String(me?.userId)?"chat-message own":"chat-message"} key={message.id}><b>{message.username}</b><span>{message.message}</span><small>{new Date(message.createdAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</small>{String(message.userId)!==String(me?.userId)&&<small><button type="button" className="text-button" onClick={()=>reportMessage(message.id)}>Report</button> <button type="button" className="text-button" onClick={()=>saveBlocked([...blocked,String(message.userId)])}>Block</button></small>}</div>) : <p className="muted">Room chat is ready. Say hello to the players.</p>}</div>{blocked.length>0&&<button type="button" className="text-button" onClick={()=>saveBlocked([])}>Unblock all ({blocked.length})</button>}<div className="reaction-bar">{["👏","🔥","🎲","💰","😮","👍"].map(reaction=><button type="button" key={reaction} onClick={()=>sendReaction(reaction)}>{reaction}</button>)}</div>{chatReactions.slice(-3).map((reaction,index)=><span className="reaction-pop" key={reaction.userId+reaction.createdAt+index}>{reaction.reaction} {reaction.username}</span>)}<form className="chat-compose" onSubmit={sendChat}><input maxLength={280} value={chatInput} onChange={e=>setChatInput(e.target.value)} placeholder="Message your room (280 characters max)"/><button className="primary" disabled={!chatInput.trim()}>Send</button></form></section><button type="button" className="chat-toggle" aria-label={chatOpen ? "Close chat" : "Open chat"} aria-expanded={chatOpen} onClick={() => setChatOpen(o => !o)}>{chatOpen ? "✕" : <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>}</button></div>
      

      

    </>
    }
    {room && me && room.state?.phase === "playing" ? (
      <div className="mobile-action-bar" aria-label="Quick actions">
        <div className="mab-meta">
          <span className={"turn-pill " + (myTurn ? "active" : "")}>{myTurn ? "YOUR TURN" : (current?.name || "…")}</span>
          <span className="cash-pill">${money(me.cash || 0)}</span>
        </div>
        <div className="mab-actions">
          {myTurn && !me?.hasRolled && !me?.pendingDebt && (
            <button className="primary" disabled={busy} onClick={rollNow}>Roll dice</button>
          )}
          {myTurn && me?.hasRolled && !me?.pendingDebt && (
            <button className="secondary" disabled={busy} onClick={() => game("end-turn")}>End Turn</button>
          )}
          {myTurn && selectedTile && selectedTile.purchaseAvailable !== false && !selectedTile.ownerId && ["property","transport","utility"].includes(selectedTile.type) && me?.position === selected && (
            <button className="primary" disabled={busy} onClick={() => game("purchase", { tileId: selectedTile.id })}>Buy ${money(selectedTile.price)}</button>
          )}
          {myTurn && me?.pendingDebt ? (
            <button className="danger" disabled={busy} onClick={() => game("debt/settle")}>Pay now</button>
          ) : null}
        </div>
      </div>
    ) : null}
    {cardAt !== null && room?.state?.tiles?.[cardAt] && (() => {
      const t = room.state.tiles[cardAt], owner = tileOwner(t), mine = owner && owner.userId === me?.userId;
      const buyable = ["property", "transport", "utility"].includes(t.type);
      const playing = room.state.phase === "playing";
      const act = (fn) => () => { setCardAt(null); fn(); };
      return <div className="jail-overlay" onClick={() => setCardAt(null)}><div className="jail-popup tile-card-popup" role="dialog" aria-label={t.name} onClick={e => e.stopPropagation()}>
        <h2>{t.name}</h2>
        {buyable ? <p>Price ${money(t.price)} · Rent {t.mortgaged ? "band (mortgaged)" : "$" + money(Math.round(t.price * 0.1) * [1, 2, 4, 7, 10][t.level || 0])}<br/>Owner: {owner ? (mine ? "You" : owner.name) : "none"}{t.level ? " · Level " + t.level : ""}</p> : <p>{t.amount ? "Pay $" + money(t.amount) : "This space can’t be bought."}</p>}
        <div className="end-actions">
          {myTurn && buyable && !owner && t.purchaseAvailable !== false && me?.position === cardAt && <button className="primary" disabled={busy} onClick={act(() => game("purchase", { tileId: t.id }))}>Buy</button>}
          {myTurn && mine && t.mortgaged && <button className="secondary" disabled={busy} onClick={act(() => game("redeem", { tileId: t.id }))}>Redeem ${money(Math.floor(t.price / 2 * 1.1))}</button>}
          {myTurn && mine && t.type === "property" && !t.mortgaged && <button className="secondary" disabled={busy} onClick={act(() => game("business", { tileId: t.id, businessType: "house" }))}>Build $2,000</button>}
          {myTurn && mine && !t.level && !t.mortgaged && <button className="secondary" disabled={busy} onClick={act(() => game("mortgage", { tileId: t.id }))}>Mortgage +${money(Math.floor(t.price / 2))}</button>}
          {playing && mine && !t.mortgaged && <button className="secondary" disabled={busy} onClick={act(() => confirmSell(t))}>Sell</button>}
          <button className="secondary" onClick={() => setCardAt(null)}>Close</button>
        </div>
      </div></div>;
    })()}
    {!!tutorial && room?.state?.phase === "playing" && <div className="jail-overlay"><div className="jail-popup" role="dialog" aria-label="How to play">
      <h2>{["🎲 Roll the dice", "🏠 Buy property", "💰 Rent and loans"][tutorial - 1]}</h2>
      <p>{["Tap Roll dice on your turn. Your token moves that many tiles.", "Land on an empty city and tap Buy. Tap any tile to see its price and rent.", "You get rent when others land on your city. Low on money? Take a loan from the Menu at 5% interest per round."][tutorial - 1]}</p>
      <div className="end-actions"><button className="secondary" onClick={closeTutorial}>Skip</button><button className="primary" onClick={() => tutorial < 3 ? setTutorial(tutorial + 1) : closeTutorial()}>{tutorial < 3 ? "Next (" + tutorial + "/3)" : "Start"}</button></div>
    </div></div>}
    {ask && <div className="jail-overlay"><div className="jail-popup" role="alertdialog" aria-modal="true" aria-labelledby="ask-title"><h2 id="ask-title">{ask.title}</h2><p>{ask.text}</p><div className="end-actions"><button className="secondary" autoFocus onClick={() => setAsk(null)}>Cancel</button><button className="danger" disabled={busy} onClick={() => { setAsk(null); ask.run(); }}>{ask.yes}</button></div></div></div>}
    {jailPopup && <div className="jail-overlay"><div className="jail-popup" role="alertdialog" aria-modal="true" aria-labelledby="jail-title"><h2 id="jail-title">🔒 You are in jail</h2><p>{"Tap Pay now to pay the $" + money(jailPopup.amount) + " fine."}</p><button className="primary" autoFocus onClick={() => setJailPopup(null)}>OK</button></div></div>}
      {notice && <div className="toast" role="status">{notice}<button onClick={() => setNotice("")}>×</button></div>}
    {!room && <footer>© {appConfig.copy?.appName || "PROMPT FOUNDRY"}</footer>}
  </main>;
}
