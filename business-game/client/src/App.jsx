import { useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const SOCKET_URL = API.replace(/\/api\/?$/, "");
const COMPACT_QUERY = "(orientation: landscape) and (max-width: 1099px)";
const money = (n = 0) => new Intl.NumberFormat("en-IN").format(n);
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
const GROUP_COLORS = { capital: "#ef5b5b", west: "#f08c3a", central: "#f2c14e", east: "#62c370", north: "#4fb3e8", heritage: "#c77dff", south: "#ff7aa8", coastal: "#2ec4b6", global: "#ef5b5b", europe: "#4fb3e8", "middle-east": "#f2c14e", asia: "#ff7aa8", pacific: "#2ec4b6", americas: "#62c370", africa: "#f08c3a" };
const shortName = (name = "") => name.replace(/\s/g, "").slice(0, 3).toUpperCase();

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("ce-token") || "");
  const [user, setUser] = useState(null);
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [board, setBoard] = useState("india");
  const [matchLength, setMatchLength] = useState("classic");
  const [room, setRoom] = useState(null);
  const [roomCode, setRoomCode] = useState("");
  const [leaderboard, setLeaderboard] = useState([]);
  const [recentMatches, setRecentMatches] = useState([]);
  const [selected, setSelected] = useState(null);
  const [tradeTargetId, setTradeTargetId] = useState("");
  const [tradeGivePropertyId, setTradeGivePropertyId] = useState("");
  const [tradeTakePropertyId, setTradeTakePropertyId] = useState("");
  const [tradeGiveCash, setTradeGiveCash] = useState("0");
  const [tradeTakeCash, setTradeTakeCash] = useState("0");
  const [notice, setNotice] = useState("");
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [chatReactions, setChatReactions] = useState([]);
  const socketRef = useRef(null);
  const boardRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState(null);
  const autoEndRef = useRef(false);
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 1100px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1100px)");
    const update = () => setWide(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const [compact, setCompact] = useState(() => window.matchMedia(COMPACT_QUERY).matches);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(COMPACT_QUERY);
    const update = () => setCompact(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  function clearSession() {
    localStorage.removeItem("ce-token");
    setToken("");
    setUser(null);
    setRoom(null);
  }

  async function api(path, options = {}) {
    const res = await fetch(API + path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || res.statusText || "Request failed");
    return data;
  }

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api("/auth/me").then((u) => { if (!cancelled) setUser(u); }).catch(() => {
      if (!cancelled) clearSession();
    });
    return () => { cancelled = true; };
  }, [token]);

  useEffect(() => {
    const inviteCode = new URLSearchParams(window.location.search).get("room");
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
    const socket = io(SOCKET_URL, { auth: { token } });
    socketRef.current = socket;
    let chatInitialized = false;
    socket.on("connect", () => { chatInitialized = false; socket.emit("room:join", { roomId: room._id }); });
    socket.on("room:branch", (nextRoom) => { setRoom(nextRoom); setChatMessages(nextRoom.chat || []); });
    socket.on("room:state", (latest) => {
      if (String(latest?._id) === String(room._id)) {
        setRoom(latest);
        if (!chatInitialized) { setChatMessages(latest.chat || []); chatInitialized = true; }
        if (latest.state?.phase === "finished") {
          api("/auth/me").then(setUser).catch(() => {});
          api("/game/leaderboard?limit=10").then(setLeaderboard).catch(() => {});
          api("/rooms/history?limit=10").then(setRecentMatches).catch(() => {});
        }
      }
    });
    socket.on("room:chat", (message) => setChatMessages(items => [...items.filter(item => item.id !== message.id), message].slice(-100)));
    socket.on("room:reaction", (reaction) => setChatReactions(items => [...items.slice(-5), reaction]));
    socket.on("game:error", (error) => setNotice(error?.message || "Live connection error"));
    return () => {
      socket.off("room:state");
      socket.off("room:branch");
      socket.off("game:error");
      socket.off("room:chat");
      socket.off("room:reaction");
      if (socketRef.current === socket) socketRef.current = null;
      socket.disconnect();
    };
  }, [room?._id, token]);

  useEffect(() => {
    if (!room?.state || room.state.phase !== "playing") return;
    const playersList = room.state.players || [];
    const cur = playersList[room.state.turnIndex % playersList.length];
    const self = playersList.find(p => String(p.userId) === String(user?._id || user?.id));
    if (!cur || !self || String(cur.userId) !== String(self.userId) || !self.hasRolled) return;
    const tile = room.state.tiles?.[self.position];
    if (tile && !tile.ownerId && ["property", "transport", "utility"].includes(tile.type)) {
      setSelected(self.position);
    }
  }, [room?.state?.turnIndex, room?.state?.lastDice, room?.state?.pendingPurchaseTileId, user?._id, user?.id]);

  useEffect(() => {
    const deadline = room?.state?.turnDeadline;
    if (!deadline || room?.state?.phase !== "playing") {
      setTurnSecondsLeft(null);
      autoEndRef.current = false;
      return undefined;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((Date.parse(deadline) - Date.now()) / 1000));
      setTurnSecondsLeft(left);
      const playersList = room?.state?.players || [];
      const cur = playersList[room.state.turnIndex % playersList.length];
      const self = playersList.find(p => String(p.userId) === String(user?._id || user?.id));
      const isMyTurn = cur && self && String(cur.userId) === String(self.userId);
      if (left <= 0 && isMyTurn && self?.hasRolled && !self?.pendingDebt && !busy && !autoEndRef.current) {
        autoEndRef.current = true;
        const t = room.state.tiles?.[self.position];
        const canBuy = room.state.pendingPurchaseTileId || (t && !t.ownerId && ["property", "transport", "utility"].includes(t.type));
        game(canBuy ? "pass-purchase" : "end-turn").catch(() => { autoEndRef.current = false; });
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [room?.state?.turnDeadline, room?.state?.turnIndex, room?.state?.phase, user?._id, user?.id, busy]);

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
      const data = await api("/auth/" + mode, { method: "POST", body: JSON.stringify(form) });
      localStorage.setItem("ce-token", data.token); setToken(data.token); setUser(data.user);
    });
  }

  async function createRoom() {
    await run(async () => { const r = await api("/rooms", { method: "POST", body: JSON.stringify({ board, mode: "online", matchLength }) }); setRoom(r); setSelected(null); }, "Your game board is ready.");
  }
  async function joinRoom() {
    await run(async () => { const r = await api("/rooms/" + roomCode.trim().toUpperCase() + "/join", { method: "POST", body: "{}" }); setRoom(r); setSelected(null); }, "Joined the city table.");
  }
  async function resume() {
    await run(async () => { const r = await api("/rooms/resume"); setRoom(r); setSelected(null); }, "Saved game loaded.");
  }

  async function game(action, body = {}) {
    await run(async () => {
      const data = await api("/game/" + room._id + "/" + action, {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "Idempotency-Key": crypto.randomUUID() }
      });
      setRoom(data.room);
      if (data.room?.state?.phase === "finished") {
        api("/auth/me").then(setUser).catch(() => {});
        api("/game/leaderboard?limit=10").then(setLeaderboard).catch(() => {});
        api("/rooms/history?limit=10").then(setRecentMatches).catch(() => {});
      }
      if (data.result?.duplicate) setNotice("This action was already applied.");
      else if (action === "roll" && data.result?.dice) setNotice("Dice: " + data.result.dice.join(" + ") + " · " + (data.result.tile || ""));
      setSelected(null);
    });
  }

  async function quit() {
    await run(async () => { await api("/rooms/" + room._id + "/quit", { method: "POST", body: "{}" }); setRoom(null); }, "Left the table.");
  }

  async function addAI(difficulty) {
    await run(async () => {
      const data = await api("/rooms/" + room._id + "/ai-fill", { method: "POST", body: JSON.stringify({ difficulty, count: 1 }) });
      setRoom(data.room);
      setNotice((data.created || []).map(bot => bot.name + " joined (" + bot.difficulty + ")").join(", ") || "No open seats for AI.");
    });
  }

  const players = room?.state?.players || [];
  const current = players.length ? players[room.state.turnIndex % players.length] : null;
  const me = players.find(p => String(p.userId) === String(user?._id || user?.id));
  const selectedTile = selected == null ? null : room?.state?.tiles?.find(t => t.position === selected);
  const owned = useMemo(() => room?.state?.tiles?.filter(t => t.ownerId && players.some(p => p.userId === t.ownerId)) || [], [room, players]);
  const myTurn = room?.state?.phase === "playing" && current && me && String(current.userId) === String(me.userId);
  const tileOwner = (tile) => players.find(p => String(p.userId) === String(tile.ownerId));

  if (!token || !user) {
    return (
      <main className="auth">
        <section className="auth-card">
          <div className="brand-mark">CE</div>
          <p className="eyebrow">YOUR CITY. YOUR EMPIRE.</p>
          <h1>Build a legacy<br /><span>that lasts.</span></h1>
          <p className="muted">Buy cities, grow businesses and build your empire with up to four players.</p>
          <form onSubmit={auth}>
            {mode === "register" && <input placeholder="Player name" required value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} />}
            <input type="email" placeholder="Email address" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
            <input type="password" placeholder="Password (8+ characters)" required value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
            <button className="primary" disabled={busy}>{mode === "login" ? "Enter the empire" : "Create account"}</button>
          </form>
          <button className="text-button" onClick={() => setMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "New player? Create account" : "Already registered? Sign in"}</button>
          {notice && <p className="notice">{notice}</p>}
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark">CE</span><div><b>CITY EMPIRE</b><small>{user.username}</small></div></div>
        <div className="topbar-actions">
          {room?.roomCode && <button className="secondary" onClick={() => navigator.clipboard?.writeText(room.roomCode)}>Code {room.roomCode}</button>}
          <button className="text-button" onClick={clearSession}>Sign out</button>
        </div>
      </header>

      {!room ? (
        <section className="lobby-grid">
          <div className="panel lobby-primary">
            <p className="eyebrow">NEW GAME</p>
            <h2>Choose your board</h2>
            <div className="board-choice">
              <button className={board === "india" ? "chosen" : ""} onClick={() => setBoard("india")}>🇮🇳 India Empire</button>
              <button className={board === "world" ? "chosen" : ""} onClick={() => setBoard("world")}>🌍 World Empire</button>
            </div>
            <p className="eyebrow match-label">MATCH LENGTH</p>
            <div className="board-choice match-choice">
              <button className={matchLength === "quick" ? "chosen" : ""} onClick={() => setMatchLength("quick")}>Quick · 10</button>
              <button className={matchLength === "classic" ? "chosen" : ""} onClick={() => setMatchLength("classic")}>Classic · 25</button>
              <button className={matchLength === "empire" ? "chosen" : ""} onClick={() => setMatchLength("empire")}>Empire · 50</button>
            </div>
            <button className="primary wide" disabled={busy} onClick={createRoom}>＋ Create new table</button>
            <button className="secondary wide" disabled={busy} onClick={resume}>↻ Continue saved game</button>
          </div>
          <div className="panel join-panel lobby-primary">
            <p className="eyebrow">PLAY WITH FRIENDS</p>
            <h2>Join a table</h2>
            <input maxLength={6} placeholder="ROOM CODE" value={roomCode} onChange={e => setRoomCode(e.target.value.toUpperCase())} />
            <button className="secondary wide" disabled={busy || roomCode.trim().length < 6} onClick={joinRoom}>Join game →</button>
          </div>
        </section>
      ) : (
        <>
          <section className="game-layout" ref={boardRef}>
            <div className="board-wrap">
              <div className="board-grid">
                {(room.state?.tiles || []).map((tile, i) => {
                  const [row, col] = tilePosition(i);
                  const owner = tileOwner(tile);
                  const activeHere = players.filter(p => p.position === i);
                  return (
                    <button key={tile.id || i} className={"tile tile-" + tile.type + (selected === i ? " selected" : "") + (owner ? " owned" : "")} style={{ gridRow: row, gridColumn: col, "--tile-accent": GROUP_COLORS[tile.group] || "#8aa0c0" }} onClick={() => setSelected(i)}>
                      <span className="tile-index">{String(i + 1).padStart(2, "0")}</span>
                      <b>{tile.name}</b>
                      {tile.price ? <small>₹{money(tile.price)} CE</small> : null}
                      {owner && <em>{owner.name}</em>}
                      {activeHere.length > 0 && <span className="tokens">{activeHere.map(p => <span key={p.userId} className="token">{p.name.slice(0, 1)}</span>)}</span>}
                    </button>
                  );
                })}
                <div className="board-center">
                  <div className="center-status">
                    <p className="eyebrow">{myTurn ? "YOUR TURN" : "WAITING"}</p>
                    <b>{current?.name || "Player"}</b>
                    {myTurn && me?.hasRolled && turnSecondsLeft != null && <p className="turn-timer" aria-live="polite">⏱ {turnSecondsLeft}s</p>}
                    {myTurn && !me?.hasRolled && !me?.pendingDebt && <button className="primary roll-button" disabled={busy} onClick={() => game("roll")}>Roll dice</button>}
                    {(() => {
                      const here = room.state?.tiles?.[me?.position ?? -1];
                      const buyable = myTurn && me?.hasRolled && !me?.pendingDebt && here && !here.ownerId && ["property", "transport", "utility"].includes(here.type);
                      if (buyable) {
                        return (
                          <div className="buy-decision">
                            <button className="primary" disabled={busy || me.cash < (here.price || 0)} onClick={() => game("purchase", { tileId: here.id })}>Buy {here.name} ₹{money(here.price)}</button>
                            <button className="secondary" disabled={busy} onClick={() => game("pass-purchase")}>Pass</button>
                          </div>
                        );
                      }
                      if (myTurn && me?.hasRolled && !me?.pendingDebt) {
                        return <button className="secondary roll-button" disabled={busy} onClick={() => game("end-turn")}>End turn</button>;
                      }
                      return null;
                    })()}
                  </div>
                </div>
              </div>
            </div>
            <aside className="game-sidebar">
              <section className="panel balance-panel">
                <div className="bank-total"><span className="bank-label">YOUR BALANCE</span><b>₹{money(me?.cash || 0)} <small>CE</small></b></div>
              </section>
              <section className="panel action-panel">
                <div className="section-head"><h3>Actions</h3></div>
                {selectedTile && (
                  <div className="tool-actions">
                    {myTurn && me?.hasRolled && !selectedTile.ownerId && ["property", "transport", "utility"].includes(selectedTile.type) && me?.position === selected && (
                      <>
                        <button className="primary" disabled={busy || me.cash < (selectedTile.price || 0)} onClick={() => game("purchase", { tileId: selectedTile.id })}>Buy ₹{money(selectedTile.price)}</button>
                        <button className="secondary" disabled={busy} onClick={() => game("pass-purchase")}>Pass</button>
                      </>
                    )}
                    {myTurn && selectedTile.ownerId === me?.userId && selectedTile.type === "property" && (
                      <button className="secondary" disabled={busy} onClick={() => game("business", { tileId: selectedTile.id, businessType: "house" })}>Build</button>
                    )}
                  </div>
                )}
                {me?.pendingDebt && (
                  <div className="debt-panel">
                    <p>Debt ₹{money(me.pendingDebt.amount)}</p>
                    <button className="primary" disabled={busy} onClick={() => game("debt/settle")}>Settle</button>
                    <button className="danger" disabled={busy} onClick={() => game("bankruptcy")}>Bankruptcy</button>
                  </div>
                )}
                <div className="tool-actions" style={{ marginTop: 12 }}>
                  <button className="secondary" disabled={busy} onClick={() => game("loan", { amount: 2000 })}>Loan 2k</button>
                  <button className="danger" disabled={busy} onClick={quit}>Leave Table</button>
                </div>
                {(room.state?.phase === "waiting" || players.length < 4) && (
                  <div className="ai-panel" style={{ marginTop: 12 }}>
                    <p className="eyebrow">ADD AI</p>
                    <div className="tool-actions">
                      <button className="secondary" disabled={busy} onClick={() => addAI("easy")}>Easy</button>
                      <button className="secondary" disabled={busy} onClick={() => addAI("medium")}>Medium</button>
                      <button className="secondary" disabled={busy} onClick={() => addAI("hard")}>Hard</button>
                    </div>
                  </div>
                )}
              </section>
              <section className="panel">
                <p className="eyebrow">PLAYERS</p>
                {players.map((p, i) => (
                  <div key={p.userId} className={"player-row" + (String(current?.userId) === String(p.userId) ? " active" : "")}>
                    <b>{p.name}</b> <span>₹{money(p.cash)}</span>
                  </div>
                ))}
              </section>
            </aside>
          </section>
          {room && me && room.state?.phase === "playing" && (
            <div className="mobile-action-bar">
              <div className="mab-meta">
                <span className={"turn-pill " + (myTurn ? "active" : "")}>{myTurn ? "YOUR TURN" : (current?.name || "…")}</span>
                <span className="cash-pill">₹{money(me.cash || 0)}</span>
                {myTurn && me?.hasRolled && turnSecondsLeft != null && <span className="turn-timer-pill">⏱ {turnSecondsLeft}s</span>}
              </div>
              <div className="mab-actions">
                {myTurn && !me?.hasRolled && !me?.pendingDebt && <button className="primary" disabled={busy} onClick={() => game("roll")}>Roll dice</button>}
                {(() => {
                  const here = room.state.tiles[me?.position ?? -1];
                  const buyable = myTurn && me?.hasRolled && !me?.pendingDebt && here && !here.ownerId && ["property", "transport", "utility"].includes(here.type);
                  if (buyable) {
                    return (
                      <>
                        <button className="primary" disabled={busy || me.cash < (here.price || 0)} onClick={() => game("purchase", { tileId: here.id })}>Buy ₹{money(here.price)}</button>
                        <button className="secondary" disabled={busy} onClick={() => game("pass-purchase")}>Pass</button>
                      </>
                    );
                  }
                  if (myTurn && me?.hasRolled && !me?.pendingDebt) {
                    return <button className="secondary" disabled={busy} onClick={() => game("end-turn")}>End turn</button>;
                  }
                  return null;
                })()}
              </div>
            </div>
          )}
        </>
      )}
      {notice && <div className="toast" role="status">{notice}<button onClick={() => setNotice("")}>×</button></div>}
      <footer>© CITY EMPIRE</footer>
    </main>
  );
}
