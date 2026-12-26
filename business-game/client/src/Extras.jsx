import { useEffect, useState } from "react";

const money = (n) => "$" + Number(n || 0).toLocaleString("en-US");

export function Cards({ me, myTurn, busy, game }) {
  if (!me.cards?.length) return null;
  return <div className="extra-box"><b>🃏 Aapke cards</b>
    {me.cards.map(c => <button key={c.id} className="secondary" disabled={busy || !myTurn} onClick={() => game("card", { cardId: c.id })}>{c.name} chalao</button>)}
  </div>;
}

export function Auction({ room, me, players, myTurn, busy, game }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = room.state, a = s.auction;
  if (!a) {
    const tile = s.tiles.find(t => t.id === s.pendingPurchaseTileId);
    return myTurn && me.hasRolled && tile && !tile.ownerId
      ? <button className="secondary auction-start" disabled={busy} onClick={() => game("auction", { tileId: tile.id })}>🔨 {tile.name} auction</button> : null;
  }
  const tile = s.tiles.find(t => t.id === a.tileId);
  const left = Math.max(0, Math.ceil((a.endsAt - now) / 1000));
  const next = Math.max(Math.ceil(tile.price / 2), a.highBid + 100);
  return <div className="jail-overlay"><div className="jail-popup">
    <h2>🔨 {tile.name}</h2>
    <p>{a.highBidder ? `${players.find(p => p.userId === a.highBidder)?.name}: ${money(a.highBid)}` : "Abhi koi boli nahi"}</p>
    <p>⏱ {left}s</p>
    {left > 0
      ? <button className="primary" disabled={busy || me.cash < next || a.highBidder === me.userId} onClick={() => game("auction/bid", { amount: next })}>Boli lagao {money(next)}</button>
      : <button className="primary" disabled={busy} onClick={() => game("auction/close")}>Auction band karo</button>}
  </div></div>;
}

export function Trade({ room, me, players, busy, game, respond }) {
  const empty = { to: "", give: "", take: "", pay: "", ask: "" };
  const [f, setF] = useState(empty);
  const others = players.filter(p => p.userId !== me.userId && !p.isAI && !p.bankrupt);
  const owned = (id) => room.state.tiles.filter(t => t.ownerId === id);
  const name = (id) => room.state.tiles.find(t => t.id === id)?.name;
  const offers = (room.state.tradeOffers || []).filter(t => t.status === "pending" && [t.from, t.to].includes(String(me.userId)));
  if (!others.length) return null;
  const select = (key, label, list) => <select aria-label={label} value={f[key]} onChange={e => setF({ ...f, [key]: e.target.value })}>
    <option value="">{label}</option>{list.map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select>;
  const cash = (key, label) => <input type="number" min="0" placeholder={label} value={f[key]} onChange={e => setF({ ...f, [key]: e.target.value })}/>;
  return <details className="extra-box"><summary>🤝 Trade{offers.length ? ` (${offers.length})` : ""}</summary>
    {offers.map(t => <div key={t.id}>
      <small>{players.find(p => String(p.userId) === t.from)?.name} deta hai: {[...t.offerTileIds.map(name), money(t.offerCash)].join(", ")} · maangta hai: {[...t.requestTileIds.map(name), money(t.requestCash)].join(", ")}</small>
      {t.to === String(me.userId) && <button className="primary" disabled={busy} onClick={() => respond(t.id, true)}>Accept</button>}
      <button className="secondary" disabled={busy} onClick={() => respond(t.id, false)}>{t.to === String(me.userId) ? "Mana karo" : "Cancel"}</button>
    </div>)}
    {select("to", "Kiske saath?", others.map(p => [p.userId, p.name]))}
    {select("give", "Aap denge", owned(me.userId).map(t => [t.id, t.name]))}
    {select("take", "Aap lenge", owned(f.to).map(t => [t.id, t.name]))}
    {cash("pay", "Aap cash denge")}
    {cash("ask", "Aap cash lenge")}
    <button className="primary" disabled={busy || !f.to || !(f.give || f.take)} onClick={() => { game("trade", { to: f.to, offerTileIds: f.give ? [f.give] : [], requestTileIds: f.take ? [f.take] : [], offerCash: Number(f.pay) || 0, requestCash: Number(f.ask) || 0 }); setF(empty); }}>Offer bhejo</button>
  </details>;
}
