#!/usr/bin/env python3
"""Progress bar on matchmaking / server-start wait (MatchCountdown)."""
from pathlib import Path
import re

app = Path("business-game/client/src/App.jsx")
s = app.read_text()

new_fn = r'''function MatchCountdown({ until }) {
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
      <p className="start-progress-label">{starting ? "Game shuru ho raha hai..." : `Server start \u00b7 players dhoondh rahe hain... ${left}s`}</p>
      <div className="start-progress-track" aria-hidden="true">
        <div className={"start-progress-fill" + (starting ? " start-progress-pulse" : "")} style={{ width: pct + "%" }} />
      </div>
      <small className="start-progress-hint">{starting ? "Board ready \u00b7 wait a moment" : "Online match jaldi start hoga"}</small>
    </div>
  );
}'''
# Fix mid-dot to real character in template
new_fn = new_fn.replace("\\u00b7", "\u00b7")

if "start-progress" not in s:
    m = re.search(r"function MatchCountdown\(\{ until \}\) \{.*?\n\}", s, re.S)
    if not m:
        raise SystemExit("MatchCountdown not found")
    s = s[: m.start()] + new_fn + s[m.end() :]
    print("MatchCountdown upgraded")
else:
    print("MatchCountdown already has start-progress")

s2 = s.replace(
    '{(() => { const maxR = ({ quick: 10, classic: 25, empire: 50 })[room.matchLength || "classic"] || 25;',
    '{room.state.phase !== "waiting" && (() => { const maxR = ({ quick: 10, classic: 25, empire: 50 })[room.matchLength || "classic"] || 25;',
    1,
)
if s2 != s:
    s = s2
    print("round progress gated on waiting")
elif 'phase !== "waiting" && (() => { const maxR' in s:
    print("round progress already gated")
else:
    print("round progress gate skip")

app.write_text(s)
print("App", len(s))
assert "start-progress" in s

css_path = Path("business-game/client/src/ui-extras.css")
block = """

/* Server / matchmaking start progress */
.start-progress {
  width: min(260px, 85%);
  margin: 8px auto 4px;
  text-align: center;
}
.start-progress-label {
  margin: 0 0 6px;
  font: 700 13px/1.35 system-ui;
  color: #ffd77d;
}
.start-progress-hint {
  display: block;
  margin-top: 6px;
  color: #9eb1cb;
  font: 600 11px/1.3 system-ui;
}
.start-progress-track {
  height: 10px;
  border-radius: 999px;
  background: #1a314d;
  border: 1px solid #3a5575;
  overflow: hidden;
  box-shadow: inset 0 1px 3px #0006;
}
.start-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #5ec8ff, #f2c14e 55%, #7ddea0);
  box-shadow: 0 0 10px #5ec8ff66;
  transition: width 0.25s linear;
}
.start-progress-pulse {
  animation: start-bar-pulse 0.9s ease-in-out infinite;
  width: 100% !important;
}
@keyframes start-bar-pulse {
  0%, 100% { opacity: 0.55; filter: brightness(1); }
  50% { opacity: 1; filter: brightness(1.25); }
}
"""
cur = css_path.read_text() if css_path.exists() else ""
if "start-progress-track" not in cur:
    css_path.write_text(cur.rstrip() + "\n" + block)
    print("css ok")
else:
    print("css already")
