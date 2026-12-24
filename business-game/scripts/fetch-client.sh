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
  if grep -q "rules-strip" "$app" 2>/dev/null; then
    echo "==> rules-strip already present"
    return 0
  fi
  # Inject 4 equal rule cards after asset-strip closing
  python3 - "$app" "$css" "$board" <<'PY'
import sys
from pathlib import Path
app_path, css_path, board_path = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
app = app_path.read_text()
rules = '''
      <section className="panel rules-strip">
        <div className="rules-grid">
          <div className="rules-card chance-card"><p className="cc-title">CHANCE</p><ol><li>Advance to Start</li><li>Pay ₹1,000</li><li>Move forward 3 spaces</li><li>Get out of Jail free</li><li>Bank pays you ₹1,500</li></ol></div>
          <div className="rules-card community-card"><p className="cc-title">COMMUNITY CHEST</p><ol><li>Advance to nearest Railway</li><li>Get ₹1,000</li><li>Collect ₹2,000</li><li>Pay ₹1,000</li><li>Win a free property</li></ol></div>
          <div className="rules-card loan-card"><p className="cc-title">LOAN RULES</p><ol><li>Take loan: fixed ₹10,000</li><li>5% interest auto each round</li><li>Max until 5% hits ₹10,000/round</li><li>Loans ≥ ₹25k: free-release on START</li><li>Loans ≥ ₹50k: sell / auto-sell on START</li></ol></div>
          <div className="rules-card bank-card"><p className="cc-title">BANK RULES</p><ol><li>Mortgage = half price, no rent</li><li>Redeem = mortgage + 10%</li><li>Pass START: +₹2,000 salary</li><li>Unpaid interest rolls into loan</li><li>Bankruptcy: assets return to bank</li></ol></div>
        </div>
      </section>
'''
marker = 'claim your first property.</p>}</div></section>'
if marker in app:
    app = app.replace(marker, marker + rules, 1)
elif 'asset-strip' in app:
    i = app.find('asset-strip')
    j = app.find('</section>', i)
    if j > 0:
        app = app[:j+10] + rules + app[j+10:]
# dice field alias
app = app.replace('(room.state.lastDice || []).join("-")}', '((room.state.lastDice || room.state.dice) || []).join("-")}')
app = app.replace('room.state.lastDice ? `Dice: ${room.state.lastDice.join(" and ")}`', '(room.state.lastDice || room.state.dice) ? `Dice: ${(room.state.lastDice || room.state.dice).join(" and ")}`')
app = app.replace('(room.state.lastDice && room.state.lastDice[0] ? room.state.lastDice : [null, null])', '(((room.state.lastDice || room.state.dice) && (room.state.lastDice || room.state.dice)[0]) ? (room.state.lastDice || room.state.dice) : [null, null])')
app_path.write_text(app)
css = css_path.read_text() if css_path.exists() else ''
if 'rules-strip' not in css:
    css += '''
.rules-strip{margin:16px 0 24px;padding:16px}
.rules-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.rules-card{border-radius:14px;padding:14px 16px;border-top:5px solid #c9a227;background:linear-gradient(180deg,#fff8e7,#f5e6c0);color:#3a2a10;min-height:160px}
.rules-card .cc-title{margin:0 0 8px;font-weight:800;font-size:12px;letter-spacing:.12em;color:#8a6a20}
.rules-card ol{margin:0;padding-left:1.15em;font-size:12px;line-height:1.45}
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
        board += '\n.center-cards-row .chance-card,.center-cards-row .community-card{display:none}\n'
        board_path.write_text(board)
print('patched rules UI')
PY
  echo "==> Injected rules-strip + dice alias"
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
if ! grep -q "rules-strip" "$CLIENT_SRC/App.jsx" 2>/dev/null; then
  echo "WARN: rules-strip not found after patch"
fi
echo "==> Client ready ($ok/4 files present)."
exit 0
