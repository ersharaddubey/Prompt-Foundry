#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CLIENT_SRC="$ROOT/client/src"
PARTS="$CLIENT_SRC/.parts"

assemble_from_parts() {
  if [[ ! -d "$PARTS" ]]; then return 1; fi
  local b64file="$CLIENT_SRC/.client_bundle.b64"
  : > "$b64file"
  local i=0
  while true; do
    local part=$(printf "%s/client_bundle_%02d.b64" "$PARTS" "$i")
    if [[ ! -f "$part" ]]; then break; fi
    tr -d '\n' < "$part" >> "$b64file"
    i=$((i + 1))
  done
  if [[ ! -s "$b64file" ]]; then rm -f "$b64file"; return 1; fi
  echo "==> Assembling client from $i base64 parts..."
  if ! base64 -d "$b64file" | tar -xzf - -C "$CLIENT_SRC"; then
    echo "ERROR: failed to decode/extract client bundle"
    rm -f "$b64file"; return 1
  fi
  rm -f "$b64file"
  return 0
}

patch_rules_ui() {
  local app="$CLIENT_SRC/App.jsx"
  local css="$CLIENT_SRC/style.css"
  local board="$CLIENT_SRC/board.css"
  [[ -f "$app" ]] || return 0

  python3 - "$app" "$css" "$board" <<'PY'
import sys
from pathlib import Path
app_path, css_path, board_path = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
app = app_path.read_text()

rules = '''
      <section className="panel rules-strip">
        <div className="rules-grid">
          <div className="rules-card chance-card">
            <p className="cc-title">CHANCE</p>
            <ol>
              <li>Advance to Start</li>
              <li>Pay ₹1,000</li>
              <li>Move forward 3 spaces</li>
              <li>Get out of Jail free</li>
              <li>Bank pays you ₹1,500</li>
            </ol>
          </div>
          <div className="rules-card community-card">
            <p className="cc-title">COMMUNITY CHEST</p>
            <ol>
              <li>Advance to nearest Railway</li>
              <li>Get ₹1,000</li>
              <li>Collect ₹2,000</li>
              <li>Pay ₹1,000</li>
              <li>Win a free property</li>
            </ol>
          </div>
          <div className="rules-card loan-card">
            <p className="cc-title">HOW TO USE LOAN</p>
            <ol>
              <li>Cash kam ho to Actions se <b>Loan 10k</b> dabao — account mein ₹10,000 aa jayenge</li>
              <li>Har round khatam hone par bank loan par <b>5% byaj</b> kaat lega (auto)</li>
              <li>Byaj cash se nahi kata to wo bhi loan mein jud jayega — jaldi wapas chukao</li>
              <li>Jab tak round ka 5% byaj ₹10,000 se kam hai, aur loan le sakte ho</li>
              <li>Loan ₹25,000+ ho aur START pe aao → bank free relief de sakta hai (mehengi property free)</li>
              <li>Loan ₹50,000+ ho aur START pe aao → bechna padega; nahi becha to bank sabse mehengi property khud bech dega</li>
            </ol>
          </div>
          <div className="rules-card bank-card">
            <p className="cc-title">WHAT THE BANK DOES</p>
            <ol>
              <li>Property select karke <b>Mortgage</b> → aadhi keemat cash milti hai; us property se rent nahi aata</li>
              <li>Baad mein <b>Redeem</b> se wapas kholo — aadhi keemat + 10% byaj dena padega</li>
              <li>Har baar START se guzarte hi bank ₹2,000 salary deta hai</li>
              <li>Loan / rent nahi de sakte to pehle mortgage ya sell try karo</li>
              <li>Phir bhi nahi bacha to <b>Bankruptcy</b> — saari property bank ke paas chali jati hai</li>
            </ol>
          </div>
        </div>
      </section>
'''

# Replace existing rules-strip if present, else inject
import re
if 'rules-strip' in app:
    app = re.sub(
        r'<section className="panel rules-strip">[\s\S]*?</section>',
        rules.strip(),
        app,
        count=1,
    )
    print('replaced existing rules-strip')
else:
    marker = 'claim your first property.</p>}</div></section>'
    if marker in app:
        app = app.replace(marker, marker + '\n' + rules, 1)
        print('injected rules-strip')
    elif 'asset-strip' in app:
        i = app.find('asset-strip')
        j = app.find('</section>', i)
        if j > 0:
            app = app[:j+10] + '\n' + rules + app[j+10:]
            print('injected after asset-strip')

# dice field alias
app = app.replace('(room.state.lastDice || []).join("-")}', '((room.state.lastDice || room.state.dice) || []).join("-")}')
app = app.replace(
    'room.state.lastDice ? `Dice: ${room.state.lastDice.join(" and ")}`',
    '(room.state.lastDice || room.state.dice) ? `Dice: ${(room.state.lastDice || room.state.dice).join(" and ")}`',
)
app = app.replace(
    '(room.state.lastDice && room.state.lastDice[0] ? room.state.lastDice : [null, null])',
    '(((room.state.lastDice || room.state.dice) && (room.state.lastDice || room.state.dice)[0]) ? (room.state.lastDice || room.state.dice) : [null, null])',
)
# Sell button + debt hint
if 'game("sell"' not in app:
    anchor = '{myTurn && selectedTile.ownerId === me?.userId && !selectedTile.level && !selectedTile.mortgaged &&'
    sell = '{selectedTile.ownerId === me?.userId && !selectedTile.mortgaged && <button className="secondary" disabled={busy} onClick={() => game("sell", { tileId: selectedTile.id })}>Sell to bank</button>}'
    due = '<p className="muted">₹{money(me.pendingDebt.amount)} due</p>'
    assert anchor in app and due in app, 'debt UI anchors not found'
    app = app.replace(anchor, sell + anchor, 1)
    app = app.replace(due, due + '<p className="muted">Short of cash? Select your property to sell or mortgage it, or take a loan.</p>', 1)
app_path.write_text(app)

css = css_path.read_text() if css_path.exists() else ''
if 'rules-strip' not in css:
    css += '''
.rules-strip{margin:16px 0 24px;padding:16px}
.rules-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.rules-card{border-radius:14px;padding:14px 16px;border-top:5px solid #c9a227;background:linear-gradient(180deg,#fff8e7,#f5e6c0);color:#3a2a10;min-height:180px}
.rules-card .cc-title{margin:0 0 8px;font-weight:800;font-size:12px;letter-spacing:.12em;color:#8a6a20}
.rules-card ol{margin:0;padding-left:1.15em;font-size:12px;line-height:1.5}
.rules-card.chance-card{border-top-color:#e07a3d}
.rules-card.community-card{border-top-color:#3d8fd1}
.rules-card.loan-card{border-top-color:#f2c14e}
.rules-card.bank-card{border-top-color:#62c370}
@media(max-width:900px){.rules-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:520px){.rules-grid{grid-template-columns:1fr}}
'''
    css_path.write_text(css)

if board_path.exists():
    board = board_path.read_text()
    if 'hide center chance' not in board:
        board += '\n/* hide center chance/community — moved below assets */\n.center-cards-row .chance-card,.center-cards-row .community-card{display:none}\n'
        board_path.write_text(board)
# Keep the four rule cards in one row (overrides the board's .chance-card/.community-card placement)
css_one_row = """
/* rules one row */
.rules-grid{grid-template-columns:repeat(4,minmax(0,1fr));align-items:stretch}
.rules-grid>.rules-card{grid-column:auto;grid-row:auto;width:auto;height:auto;justify-self:stretch;align-self:stretch;font-size:inherit;padding:16px 18px;border-top-width:5px}
.rules-grid>.loan-card{order:1}.rules-grid>.bank-card{order:2}.rules-grid>.chance-card{order:3}.rules-grid>.community-card{order:4}
@media(max-width:1100px){.rules-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.rules-grid{grid-template-columns:1fr}}
"""
for name in ('style.css', 'board.css'):
    f = app_path.parent / name
    if name == 'board.css' and f.exists() and '/* rules one row */' not in f.read_text():
        f.write_text(f.read_text() + css_one_row)
# Floating chat icon + single game header
if 'chat-dock' not in app:
    state = 'const [chatReactions, setChatReactions] = useState([]);'
    assert state in app, 'chat state anchor not found'
    app = app.replace(state, state + """
  const [chatOpen, setChatOpen] = useState(false);
  useEffect(() => {
    const feed = document.querySelector(".chat-dock .chat-feed");
    if (feed) feed.scrollTop = feed.scrollHeight;
  }, [chatMessages, chatOpen, room?._id]);""", 1)
    m = re.search(r'<section className="panel chat-panel">[\s\S]*?</section>', app)
    assert m, 'chat panel not found'
    dock = ('<div className={chatOpen ? "chat-dock open" : "chat-dock"}>' + m.group(0) +
            '<button type="button" className="chat-toggle" aria-label={chatOpen ? "Close chat" : "Open chat"} aria-expanded={chatOpen} onClick={() => setChatOpen(o => !o)}>'
            '{chatOpen ? "✕" : <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>}'
            '</button></div>')
    app = app[:m.start()] + dock + app[m.end():]

    start = app.find('<div className="game-heading">')
    end = app.find('{room.state.phase === "finished" && <section', start)
    top = app.find('<div className="top-user">')
    assert -1 < top < start < end, 'header anchors not found'
    heading = app[start:end].rstrip()
    head = heading[len('<div className="game-heading">'):heading.index('<div className="turn-indicator">')].rstrip()
    assert head.endswith('</div>'), 'unexpected heading markup'
    app = app[:start] + app[end:]
    app = app[:top] + '{room && <div className="header-room">' + head[:-len('</div>')] + '</div></div>}\n      ' + app[top:]
    app_path.write_text(app)
chat_css = """
/* chat dock */
.header-room{display:flex;flex:1;flex-wrap:wrap;align-items:center;justify-content:center;gap:10px;min-width:0;padding:0 12px}
.header-room>div{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.header-room .eyebrow,.header-room .room-invite-actions{margin:0}
.chat-dock{position:fixed;right:16px;bottom:16px;z-index:40;display:flex;flex-direction:column;align-items:flex-end;gap:10px}
.chat-dock .chat-panel{display:none;margin:0;width:min(340px,calc(100vw - 32px));max-height:min(600px,calc(100vh - 110px));overflow:auto;box-shadow:0 18px 50px rgba(0,0,0,.55)}
.chat-dock.open .chat-panel{display:block}
.chat-dock .chat-feed{max-height:280px;overflow-y:auto}
.chat-toggle{width:56px;height:56px;padding:0;border:0;border-radius:50%;display:grid;place-items:center;font-size:22px;cursor:pointer;background:#f2c14e;color:#101a33;box-shadow:0 8px 24px rgba(0,0,0,.45)}
.toast{right:auto;left:16px}
@media(max-width:900px){.header-room{order:3;flex-basis:100%;padding:0}.topbar{flex-wrap:wrap}.chat-dock{bottom:calc(96px + env(safe-area-inset-bottom,0px));right:10px}.chat-dock .chat-panel{max-height:60vh}}
"""
board_css = app_path.parent / 'board.css'
if board_css.exists() and '/* chat dock */' not in board_css.read_text():
    board_css.write_text(board_css.read_text() + chat_css)
print('patched rules UI')
PY
  echo "==> Injected / refreshed rules-strip (player how-to)"
}

echo "==> Assembling in-repo client from .parts..."
assemble_from_parts || { echo "ERROR: could not assemble client from .parts"; exit 1; }
patch_rules_ui

ok=0
for f in App.jsx style.css board.css main.jsx; do
  if [[ -f "$CLIENT_SRC/$f" && -s "$CLIENT_SRC/$f" ]]; then
    echo "  ok client/src/$f ($(wc -c < "$CLIENT_SRC/$f") bytes)"
    ok=$((ok + 1))
  else
    echo "  MISSING client/src/$f"
  fi
done
if [[ "$ok" -ne 4 ]]; then echo "ERROR: expected 4 client source files, found $ok"; exit 1; fi
if ! grep -q "HOW TO USE LOAN" "$CLIENT_SRC/App.jsx" 2>/dev/null; then
  echo "WARN: loan how-to text not found after patch"
fi
echo "==> Client ready ($ok/4 files present)."
exit 0
