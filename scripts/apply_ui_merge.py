#!/usr/bin/env python3
from pathlib import Path
import re
p = Path("business-game/client/src/App.jsx")
s = p.read_text()

# 1) Remove portfolio button
s, n = re.subn(r'<button className="primary wide portfolio-btn"[^>]*>.*?</button>', '', s, count=1)
print("portfolio removed", n)

# 2) Player style color
s, n = re.subn(
    r'key=\{p\.userId\}>',
    'key={p.userId} style={{"--player-color": ["#ffd477", "#5ec8ff", "#7ddea0", "#ff8fab"][i % 4]}}>',
    s, count=1
)
print("player style", n)

s, n = re.subn(
    r'(<div className="player-info">\s*)<b>\{p\.name\}',
    r'\1<b className={"player-name-color token-" + (i % 4)}>{p.name}',
    s, count=1
)
print("player name color", n)

s, n = re.subn(
    r'(</div>\s*)(<strong>\{p\.bankrupt \? "OUT" : ""\}</strong>)',
    r'\1<span className={"player-color-dot token-" + (i % 4)} title="Player color" aria-hidden="true"/>\n                \2',
    s, count=1
)
print("player dot", n)

# 3) Menu panel
menu = """
          <section className="panel menu-panel">
            <div className="section-head"><h3>Menu</h3></div>
            <div className="tool-actions" style={{flexDirection:"column", gap:6}}>
              <button className="secondary" onClick={copyRoomCode}>Copy room code</button>
              <button className="secondary" onClick={shareRoom}>Share invite</button>
              <button className="secondary" onClick={() => setMenuOpen(false) || toLobby()}>Lobby</button>
              <button className="danger" onClick={confirmLeave}>Leave table</button>
            </div>
          </section>"""
s, n = re.subn(
    r'(Open seat</b><small>Invite ya join ka wait</small></div>\s*</div>\s*\)\}\s*</section>)',
    r'\1' + menu,
    s, count=1
)
print("menu panel", n)

# 4) Owner arrow
s, n = re.subn(
    r'\{owner && <em>\{owner\.name\}</em>\}',
    '{owner && <span className={"owner-arrow token-" + (players.findIndex(p => String(p.userId) === String(owner.userId)) % 4)} title={owner.name} aria-label={"Owned by " + owner.name}>&#9654;</span>}',
    s, count=1
)
print("owner arrow", n)

# 5) Remove owner-list
s, n = re.subn(r'\{compact && <aside className="owner-list"[\s\S]*?</aside>\}', '', s, count=1)
print("owner-list", n)

# 6) Remove asset-strip
s, n = re.subn(r'<section className="panel asset-strip">[\s\S]*?</section>', '', s, count=1)
print("asset-strip", n)

# 7) Move rules to lobby
m = re.search(r'<section className="panel rules-strip">[\s\S]*?</section>', s)
if not m:
    raise SystemExit("rules not found")
rules = m.group(0)
s = s[:m.start()] + s[m.end():]
rules = rules.replace('className="panel rules-strip"', 'className="panel rules-strip lobby-rules"', 1)
rules = rules.replace(
    '<div className="rules-grid">',
    '<div><p className="eyebrow">BEFORE YOU PLAY</p><h2>Game rules</h2></div>\n        <div className="rules-grid">',
    1
)
marker = 'Complete matches to appear on the leaderboard.</p>}'
idx = s.find(marker)
if idx < 0:
    raise SystemExit("leaderboard marker missing")
insert_at = idx + len(marker)
if s[insert_at:insert_at + 10].startswith('</section>'):
    insert_at += len('</section>')
    s = s[:insert_at] + '\n      ' + rules + s[insert_at:]
else:
    s = s[:insert_at] + '</section>\n      ' + rules + s[insert_at:]
print("rules moved")

for key in ["lobby-rules", "owner-arrow", "menu-panel"]:
    if key not in s:
        raise SystemExit("missing " + key)
if "asset-strip" in s:
    raise SystemExit("asset-strip remains")

p.write_text(s)
print("OK", len(s))
