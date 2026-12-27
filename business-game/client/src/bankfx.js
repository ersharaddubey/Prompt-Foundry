// Bank bar at the top, with coins that fly when your cash changes.
// Reads the balance from the page, so the web build and the APK bundle share this file.
(function () {
  var prev = null, bar = null, audio = null;
  // Phones only allow sound after a tap, so the audio is unlocked on the first one.
  function unlock() {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio = audio || new Ctx();
    if (audio.state !== "running") audio.resume();
  }
  ["pointerdown", "touchend", "keydown"].forEach(function (e) { document.addEventListener(e, unlock, true); });
  function clink(delay) {
    if (!audio) return;
    [1320, 1980].forEach(function (hz, i) {
      var t = audio.currentTime + delay + i * 0.05;
      var osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = "triangle";
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }
  function balance() { return document.querySelector(".bank-total b, .cash-pill"); }
  function center(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: Math.min(Math.max(r.top + r.height / 2, 12), innerHeight - 12) };
  }
  function fly(from, to, text) {
    var a = center(from), b = center(to);
    for (var i = 0; i < 7; i++) {
      var c = document.createElement("div");
      var coin = document.createElement("span");
      coin.textContent = "$";
      coin.style.cssText = "display:inline-block;width:26px;height:26px;line-height:22px;border-radius:50%;box-sizing:border-box;border:2px solid #b8860b;background:radial-gradient(circle at 35% 30%,#fff3b0,#f5c542 55%,#d99a1e);color:#7a5200;font:900 15px/22px system-ui;text-align:center;vertical-align:middle";
      c.appendChild(coin);
      if (!i) c.appendChild(document.createTextNode(" " + text));
      clink(i * 0.11 + 0.1);
      c.style.cssText = "position:fixed;left:0;top:0;z-index:70;pointer-events:none;white-space:nowrap;font:800 20px system-ui;color:#ffd77d";
      document.body.appendChild(c);
      var move = c.animate([
        { transform: "translate(" + a.x + "px," + a.y + "px) translate(-50%,-50%)", opacity: 1 },
        { transform: "translate(" + b.x + "px," + b.y + "px) translate(-50%,-50%)", opacity: 0.9 }
      ], { duration: 1100, delay: i * 110, easing: "ease-in-out", fill: "both" });
      move.onfinish = c.remove.bind(c);
    }
  }
  function check() {
    var el = balance();
    if (!el) { prev = null; if (bar) { bar.remove(); bar = null; } return; }
    if (!bar) {
      bar = document.createElement("div");
      bar.textContent = "\u{1F3E6}";
      bar.setAttribute("role", "img");
      bar.setAttribute("aria-label", "Bank");
      bar.className = "bank-bar";
      bar.style.cssText = "width:max-content;margin:4px auto;padding:4px 26px;border-radius:12px;background:#10223b;border:1px solid #f2c14e;color:#ffd77d;font:44px/1.15 system-ui";
      document.body.insertBefore(bar, document.body.firstChild);
    }
    var now = Number(el.textContent.replace(/[^0-9]/g, ""));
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
        var key = bn.textContent.replace(/\s*·\s*AI\s*$/i, "").trim();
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
      var key = bn.textContent.replace(/\s*·\s*AI\s*$/i, "").trim();
      window.__cePrevPlayers[key] = Number(String(sm.textContent).replace(/[^0-9]/g, "")) || 0;
    });
  }
  new MutationObserver(check).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
})();

// Popup for the visitor when a turn lands on someone else's property.
window.ceRent = function (r) {
  var o = document.createElement("div");
  o.style.cssText = "position:fixed;inset:0;z-index:60;display:grid;place-items:center;padding:20px;background:rgba(3,9,20,.72)";
  o.innerHTML = '<div role="alertdialog" aria-modal="true" style="width:min(360px,100%);text-align:center;background:#10223b;color:#f4f6fb;border:1px solid #344b69;border-radius:18px;padding:22px"><h2 style="color:#ff8fab;margin:0 0 8px">Rent due</h2><p style="font:800 28px system-ui;color:#ffd77d;margin:0 0 8px"></p><p class="rent-sub" style="color:#9eb1cb;margin:0 0 16px;line-height:1.45"></p><button class="primary" style="width:100%">Got it</button></div>';
  var amount = "$" + r.amount.toLocaleString("en-US");
  o.querySelector("p").textContent = amount;
  o.querySelector(".rent-sub").textContent = "This money goes to " + (r.toName || "the owner") + ". Use Pay now so it leaves your balance and lands in theirs.";
  o.querySelector("button").onclick = function () { o.remove(); };
  document.body.appendChild(o);
};

// Card message popup.
window.ceCard = function (text) {
  var o = document.createElement("button");
  o.textContent = text + "  (OK)";
  o.style.cssText = "position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);z-index:65;width:min(320px,90vw);background:#10223b;color:#fff;border:2px solid #f2c14e;border-radius:16px;padding:22px;font:700 16px system-ui";
  o.onclick = function () { o.remove(); };
  document.body.appendChild(o);
};
// Sound on/off button, and a chime with vibration when your turn starts.
(function () {
  var muted = false, mine = false, ctx = null;
  try { muted = localStorage.getItem("ce-muted") === "1"; } catch (e) {}
  var Ctx = window.AudioContext || window.webkitAudioContext;
  if (Ctx) {
    var start = Ctx.prototype.createOscillator;
    Ctx.prototype.createOscillator = function () {
      var osc = start.call(this);
      if (muted) osc.connect = function () {};
      return osc;
    };
  }
  document.addEventListener("pointerdown", function () {
    if (Ctx) { ctx = ctx || new Ctx(); ctx.resume(); }
  }, true);
  var b = document.createElement("button");
  b.className = "sound-btn";
    b.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:55;width:40px;height:40px;padding:0;border-radius:50%;background:#1a314d;border:1px solid #3a5575;font-size:18px";
  function paint() { b.textContent = muted ? "\u{1F507}" : "\u{1F50A}"; b.setAttribute("aria-label", muted ? "Sound off" : "Sound on"); }
  b.onclick = function () { muted = !muted; try { localStorage.setItem("ce-muted", muted ? "1" : "0"); } catch (e) {} paint(); };
  paint();
  new MutationObserver(function () {
    if (!b.isConnected && document.body) document.body.appendChild(b);
    var now = Array.prototype.some.call(document.querySelectorAll(".roll-button"), function (el) { return el.textContent === "Roll dice"; });
    if (now && !mine) {
      if (navigator.vibrate && !muted) navigator.vibrate(150);
      if (ctx) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; g.gain.value = 0.15;
        o.connect(g); g.connect(ctx.destination);
        o.start(); o.stop(ctx.currentTime + 0.25);
      }
    }
    mine = now;
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
