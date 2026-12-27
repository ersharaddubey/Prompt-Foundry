#!/usr/bin/env python3
"""Add visible match progress bar. Rules unchanged."""
from pathlib import Path

app = Path("business-game/client/src/App.jsx")
s = app.read_text()

old = '<div className="round-badge">Round {Math.min(room.state.round || 1, 25)} / 25</div>'
new = '''{(() => { const maxR = ({ quick: 10, classic: 25, empire: 50 })[room.matchLength || "classic"] || 25; const cur = Math.min(room.state.round || 1, maxR); const pct = Math.max(4, Math.min(100, Math.round((cur / maxR) * 100))); return (
                  <div className="match-progress" role="progressbar" aria-valuenow={cur} aria-valuemin={1} aria-valuemax={maxR} aria-label={"Round " + cur + " of " + maxR}>
                    <div className="match-progress-top"><span>Round {cur} / {maxR}</span><span className="match-progress-pct">{pct}%</span></div>
                    <div className="match-progress-track"><div className="match-progress-fill" style={{ width: pct + "%" }} /></div>
                  </div>
                ); })()}'''

if old not in s:
    if "match-progress" in s:
        print("progress bar already present")
    else:
        raise SystemExit("round-badge not found")
else:
    s = s.replace(old, new, 1)
    print("progress bar injected")

app.write_text(s)
print("App", len(s))

css_path = Path("business-game/client/src/ui-extras.css")
block = '''

/* Match progress bar (center board) */
.match-progress {
  width: min(220px, 70%);
  margin: 6px auto 4px;
  text-align: center;
}
.match-progress-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font: 700 11px/1.2 system-ui;
  color: #ffd77d;
  margin-bottom: 4px;
  letter-spacing: 0.02em;
}
.match-progress-pct {
  color: #9eb1cb;
  font-weight: 600;
}
.match-progress-track {
  height: 8px;
  border-radius: 999px;
  background: #1a314d;
  border: 1px solid #3a5575;
  overflow: hidden;
  box-shadow: inset 0 1px 3px #0006;
}
.match-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #f2c14e, #ff8fab 70%, #7ddea0);
  box-shadow: 0 0 8px #f2c14e66;
  transition: width 0.45s ease;
}
.round-badge { display: none !important; }
'''
cur = css_path.read_text() if css_path.exists() else ""
if "match-progress-track" not in cur:
    css_path.write_text(cur.rstrip() + "\n" + block)
    print("css ok")
else:
    print("css already")
