#!/usr/bin/env python3
"""Upgrade bankfx.js money feel without changing game rules."""
from pathlib import Path
p = Path("business-game/client/src/bankfx.js")
s = p.read_text()

old = '''    var now = Number(el.textContent.replace(/[^0-9]/g, ""));
    if (prev !== null && now !== prev) {
      var amount = "$" + Math.abs(now - prev).toLocaleString("en-US");
      if (now < prev) fly(el, bar, "-" + amount);
      else fly(bar, el, "+" + amount);
    }
    prev = now;'''

new = '''    var now = Number(el.textContent.replace(/[^0-9]/g, ""));
    if (prev !== null && now !== prev) {
      var amount = "$" + Math.abs(now - prev).toLocaleString("en-US");
      var delta = now - prev;
      var rows = document.querySelectorAll(".player-row");
      var matchEl = null, matchName = "";
      for (var ri = 0; ri < rows.length; ri++) {
        var row = rows[ri];
        var sm = row.querySelector("small");
        var bn = row.querySelector("b");
        if (!sm || !bn) continue;
        var pc = Number(String(sm.textContent).replace(/[^0-9]/g, "")) || 0;
        var key = bn.textContent.replace(/\\s*·\\s*AI\\s*$/i, "").trim();
        var was = window.__cePrevPlayers && window.__cePrevPlayers[key];
        if (typeof was === "number" && Math.abs(pc - was) === Math.abs(delta) && ((delta < 0 && pc > was) || (delta > 0 && pc < was))) {
          matchEl = row.querySelector(".player-avatar") || row;
          matchName = key;
          break;
        }
      }
      if (!window.__ceMoneyFeed) {
        window.__ceMoneyFeed = document.createElement("div");
        window.__ceMoneyFeed.className = "money-feed";
        window.__ceMoneyFeed.style.cssText = "position:fixed;left:12px;top:12px;z-index:58;display:flex;flex-direction:column;gap:6px;max-width:min(320px,70vw);pointer-events:none";
        document.body.appendChild(window.__ceMoneyFeed);
      }
      function tip(msg, color) {
        var row = document.createElement("div");
        row.style.cssText = "padding:8px 12px;border-radius:12px;background:rgba(10,24,42,.92);border:1px solid "+color+"55;color:"+color+";font:700 12px/1.35 system-ui;box-shadow:0 8px 24px #0006";
        row.textContent = msg;
        window.__ceMoneyFeed.insertBefore(row, window.__ceMoneyFeed.firstChild);
        while (window.__ceMoneyFeed.children.length > 4) window.__ceMoneyFeed.lastChild.remove();
        setTimeout(function(){ if (row.parentNode) row.remove(); }, 8000);
      }
      el.animate([{transform:"scale(1)"},{transform:"scale(1.08)",color: delta<0?"#ff8fab":"#7ddea0"},{transform:"scale(1)"}],{duration:600});
      if (matchEl && matchName) {
        if (delta < 0) { fly(el, matchEl, "-" + amount); tip("You paid " + amount + " to " + matchName, "#ff8fab"); if (navigator.vibrate) navigator.vibrate([40,30,40]); }
        else { fly(matchEl, el, "+" + amount); tip(matchName + " paid you " + amount, "#7ddea0"); if (navigator.vibrate) navigator.vibrate(80); }
      } else {
        if (delta < 0) { fly(el, bar, "-" + amount); tip("You spent " + amount, "#ff8fab"); }
        else { fly(bar, el, "+" + amount); tip("You received " + amount, "#7ddea0"); }
      }
    }
    prev = now;
    window.__cePrevPlayers = {};
    document.querySelectorAll(".player-row").forEach(function(row){
      var sm = row.querySelector("small"); var bn = row.querySelector("b");
      if (!sm || !bn) return;
      var key = bn.textContent.replace(/\\s*·\\s*AI\\s*$/i, "").trim();
      window.__cePrevPlayers[key] = Number(String(sm.textContent).replace(/[^0-9]/g, "")) || 0;
    });'''

if old not in s:
    raise SystemExit("balance block not found")
s = s.replace(old, new, 1)

old_rent = '''  o.innerHTML = '<div role="alertdialog" aria-modal="true" style="width:min(340px,100%);text-align:center;background:#10223b;color:#f4f6fb;border:1px solid #344b69;border-radius:18px;padding:22px"><h2>Visit tax</h2><p></p><button class="primary">OK</button></div>';
  var amount = "$" + r.amount.toLocaleString("en-US");
  o.querySelector("p").textContent = "Tap Pay now to pay " + amount + " to " + r.toName + ".";'''

new_rent = '''  o.innerHTML = '<div role="alertdialog" aria-modal="true" style="width:min(360px,100%);text-align:center;background:#10223b;color:#f4f6fb;border:1px solid #344b69;border-radius:18px;padding:22px"><h2 style="color:#ff8fab;margin:0 0 8px">Rent due</h2><p style="font:800 28px system-ui;color:#ffd77d;margin:0 0 8px"></p><p class="rent-sub" style="color:#9eb1cb;margin:0 0 16px;line-height:1.45"></p><button class="primary" style="width:100%">Got it</button></div>';
  var amount = "$" + r.amount.toLocaleString("en-US");
  o.querySelector("p").textContent = amount;
  o.querySelector(".rent-sub").textContent = "This money goes to " + (r.toName || "the owner") + ". Use Pay now so it leaves your balance and lands in theirs.";'''

if old_rent not in s:
    raise SystemExit("ceRent block not found")
s = s.replace(old_rent, new_rent, 1)

p.write_text(s)
print("OK bankfx", len(s))
