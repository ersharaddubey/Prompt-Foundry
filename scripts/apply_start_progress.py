#!/usr/bin/env python3
"""Progress bar on matchmaking / server-start wait (MatchCountdown). Rules unchanged."""
from pathlib import Path

app = Path("business-game/client/src/App.jsx")
s = app.read_text()

old = '''function MatchCountdown({ until }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = Math.max(0, Math.ceil((Date.parse(until) - now) / 1000));
  return <small role="timer">{left ? `Online players dhoondh rahe hain… ${left}s` : "Game shuru ho raha hai…"}</small>;
}'''

new = '''function MatchCountdown({ until }) {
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
      <p className="start-progress-label">{starting ? "Game shuru ho raha hai…" : `Server start \u00b7 players dhoondh rahe hain… ${left}s`}</p>
      <div className="start-progress-track" aria-hidden="true">
        <div className={"start-progress-fill" + (starting ? " start-progress-pulse" : "")} style={{ width: pct + "%" }} />
      </div>
      <small className="start-progress-hint">{starting ? "Board ready \u00b7 wait a moment" : "Online match jaldi start hoga"}</small>
    </div>
  );
}'''

# Also accept already-escaped ellipsis variants from file
if old not in s:
    # try unicode ellipsis already in file as ...
    old2 = old.replace("\u2026", "...")
    new2 = new  # keep unicode in replacement via actual chars
    if old2 in s:
        # rebuild new with ... if source uses ...
        pass
    if "start-progress" in s:
        print("MatchCountdown already upgraded")
    else:
        # try flexible match
        import re
        m = re.search(
            r"function MatchCountdown\(\{ until \}\) \{[\s\S]*?^\}",
            s,
            re.M,
        )
        if not m:
            raise SystemExit("MatchCountdown block not found")
        s = s[: m.start()] + new.replace("\\u00b7", "\u00b7").replace("\\u2026", "\u2026") + s[m.end() :]
        # Fix: new already has proper content - rewrite cleanly
        raise SystemExit("use flexible path")
else:
    s = s.replace(old, new, 1)
    print("MatchCountdown upgraded")

if "start-progress" not in s:
    raise SystemExit("start-progress missing after replace")

if '{(() => { const maxR = ({ quick: 10, classic: 25, empire: 50 })[room.matchLength || "classic"] || 25;' in s:
    s = s.replace(
        '{(() => { const maxR = ({ quick: 10, classic: 25, empire: 50 })[room.matchLength || "classic"] || 25;',
        '{room.state.phase !== "waiting" && (() => { const maxR = ({ quick: 10, classic: 25, empire: 50 })[room.matchLength || "classic"] || 25;',
        1,
    )
    print("round progress hidden while waiting")

app.write_text(s)
print("App", len(s))

css_path = Path("business-game/client/src/ui-extras.css")
block = '''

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
'''
cur = css_path.read_text() if css_path.exists() else ""
if "start-progress-track" not in cur:
    css_path.write_text(cur.rstrip() + "\n" + block)
    print("css ok")
else:
    print("css already")
