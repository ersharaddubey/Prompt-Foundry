#!/usr/bin/env python3
"""Money-feel copy only. Rules unchanged."""
from pathlib import Path
p = Path("business-game/client/src/App.jsx")
s = p.read_text()

s = s.replace("OUTSTANDING DEBT", "MONEY GOING OUT")
s = s.replace(
    "${money(me.pendingDebt.amount)} due",
    "${money(me.pendingDebt.amount)} to {players.find(p => String(p.userId) === String(me.pendingDebt.to))?.name || \"owner\"}",
)
s = s.replace(
    "Short of cash? Select your property to sell or mortgage it, or take a loan.",
    "This money leaves your balance and goes to them. Short? Sell/mortgage a property or take a loan, then Pay now.",
)

old = 'if (data.result?.rent && !data.result.duplicate) window.ceRent(data.result.rent);'
new = 'if (data.result?.rent && !data.result.duplicate) window.ceRent(data.result.rent); if (action === "debt/settle" && !data.result?.duplicate) setNotice("Paid - money sent to the owner"); if (action === "buy" && !data.result?.duplicate) setNotice("Property bought - cash spent");'
if old in s:
    s = s.replace(old, new, 1)
    print("game notices ok")
else:
    print("game notices skip")

p.write_text(s)
print("OK", len(s))
assert "MONEY GOING OUT" in s
assert "money sent to the owner" in s
