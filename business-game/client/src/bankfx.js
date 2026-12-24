// Bank bar at the top, with coins that fly when your cash changes.
// Reads the balance from the page, so the web build and the APK bundle share this file.
(function () {
  var prev = null, bar = null;
  function balance() { return document.querySelector(".bank-total b, .cash-pill"); }
  function center(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: Math.min(Math.max(r.top + r.height / 2, 12), innerHeight - 12) };
  }
  function fly(from, to, text) {
    var a = center(from), b = center(to);
    for (var i = 0; i < 7; i++) {
      var c = document.createElement("div");
      c.textContent = i ? "\u{1FA99}" : "\u{1FA99} " + text;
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
      bar.textContent = "\u{1F3E6} BANK";
      bar.style.cssText = "width:max-content;margin:4px auto;padding:6px 28px;border-radius:12px;background:#10223b;border:1px solid #f2c14e;color:#ffd77d;font:900 14px system-ui;letter-spacing:.1em";
      document.body.insertBefore(bar, document.body.firstChild);
    }
    var now = Number(el.textContent.replace(/[^0-9]/g, ""));
    if (prev !== null && now !== prev) {
      var amount = "$" + Math.abs(now - prev).toLocaleString("en-US");
      if (now < prev) fly(el, bar, "-" + amount);
      else fly(bar, el, "+" + amount);
    }
    prev = now;
  }
  new MutationObserver(check).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
})();

// Popup for the visitor when a turn lands on someone else's property.
window.ceRent = function (r) {
  var o = document.createElement("div");
  o.style.cssText = "position:fixed;inset:0;z-index:60;display:grid;place-items:center;padding:20px;background:rgba(3,9,20,.72)";
  o.innerHTML = '<div role="alertdialog" aria-modal="true" style="width:min(340px,100%);text-align:center;background:#10223b;color:#f4f6fb;border:1px solid #344b69;border-radius:18px;padding:22px"><h2>Visit tax</h2><p></p><button class="primary">OK</button></div>';
  var amount = "$" + r.amount.toLocaleString("en-US");
  o.querySelector("p").textContent = r.paid ? "You paid " + amount + " to " + r.toName + "." : "You owe " + r.toName + " " + amount + ". Settle the debt to continue.";
  o.querySelector("button").onclick = function () { o.remove(); };
  document.body.appendChild(o);
};
