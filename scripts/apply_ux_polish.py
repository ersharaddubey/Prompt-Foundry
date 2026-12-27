#!/usr/bin/env python3
"""UX polish: clearer feedback, auto toast, fix purchase notice. Rules unchanged."""
from pathlib import Path

app = Path("business-game/client/src/App.jsx")
s = app.read_text()

# 1) Auto-dismiss toast after 4.5s
needle = '''  const [notice, setNotice] = useState("");
  const [ask, setAsk] = useState(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);'''
insert = '''  const [notice, setNotice] = useState("");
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
  }, [notice]);'''
if needle not in s:
    raise SystemExit("notice block not found")
s = s.replace(needle, insert, 1)
print("auto-toast ok")

# 2) Fix purchase notice (was wrongly checking action === "buy") + richer roll/rent notices
old = '''if (data.result?.rent && !data.result.duplicate) window.ceRent(data.result.rent); if (action === "debt/settle" && !data.result?.duplicate) setNotice("Paid - money sent to the owner"); if (action === "buy" && !data.result?.duplicate) setNotice("Property bought - cash spent");'''
new = '''if (data.result?.rent && !data.result.duplicate) window.ceRent(data.result.rent); if (action === "debt/settle" && !data.result?.duplicate) setNotice("Paid - money sent to the owner"); if (action === "purchase" && !data.result?.duplicate) setNotice("Property bought - cash spent");'''
if old not in s:
    # already fixed or different order
    if 'action === "purchase"' in s and 'Property bought' in s:
        print("purchase notice already fixed")
    else:
        raise SystemExit("game notice chain not found")
else:
    s = s.replace(old, new, 1)
    print("purchase notice fix ok")

# 3) Richer dice notice: mention rent when applicable
old_dice = '''else if (action === "roll" && data.result?.dice) { setNotice("Dice: " + data.result.dice.join(" + ") + " · " + data.result.tile); if (typeof data.result.position === "number") setSelected(data.result.position); else setSelected(null); }'''
new_dice = '''else if (action === "roll" && data.result?.dice) { const rentBit = data.result?.rent ? " · Rent due $" + Number(data.result.rent.amount||0).toLocaleString("en-US") + (data.result.rent.toName ? " to " + data.result.rent.toName : "") : ""; setNotice("Dice: " + data.result.dice.join(" + ") + " · " + data.result.tile + rentBit); if (typeof data.result.position === "number") setSelected(data.result.position); else setSelected(null); }'''
if old_dice not in s:
    if "Rent due $" in s:
        print("dice rent notice already")
    else:
        raise SystemExit("dice notice not found")
else:
    s = s.replace(old_dice, new_dice, 1)
    print("dice rent notice ok")

# 4) Debt panel Pay button shows amount
s2 = s.replace(
    '>Pay now</button><button className="danger" disabled={busy} onClick={confirm',
    '>Pay ${money(me.pendingDebt.amount)} now</button><button className="danger" disabled={busy} onClick={confirm',
    1,
)
if s2 == s:
    print("debt panel pay label skip")
else:
    s = s2
    print("debt panel pay label ok")

app.write_text(s)
print("App OK", len(s))

# 5) CSS polish in ui-extras.css
css_path = Path("business-game/client/src/ui-extras.css")
extra = '''

/* UX polish: turn attention, debt urgency, toast */
.turn-pill.active {
  animation: ux-turn-pulse 1.6s ease-in-out infinite;
  box-shadow: 0 0 0 2px #f2c14e55;
}
@keyframes ux-turn-pulse {
  0%, 100% { filter: brightness(1); }
  50% { filter: brightness(1.25); }
}
.debt-panel {
  border: 1px solid #ff8fab88 !important;
  background: linear-gradient(180deg, #3a1c28, #10223b) !important;
  box-shadow: 0 0 0 1px #ff8fab33, 0 12px 28px #0006;
}
.toast {
  z-index: 80 !important;
  bottom: 72px !important;
  left: 50% !important;
  transform: translateX(-50%);
  border-color: #f2c14e66 !important;
  font-weight: 700;
}
.primary.roll-button:not(:disabled) {
  box-shadow: 0 0 0 2px #f2c14e44, 0 8px 20px #0005;
}
.money-feed {
  z-index: 58;
}
'''
if css_path.exists():
    cur = css_path.read_text()
    if "ux-turn-pulse" not in cur:
        css_path.write_text(cur.rstrip() + "\n" + extra)
        print("ui-extras css ok")
    else:
        print("ui-extras already polished")
else:
    css_path.write_text(extra.lstrip())
    print("ui-extras created")
