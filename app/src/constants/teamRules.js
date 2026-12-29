// Business Game + Team rules (Team Hub).
// Pehle Blue Tick / doors rules the; ab squad Business Game ke liye hai.
// Daily Game + Blue Tick style discipline (streak, freeze, miss penalty, milestones, share recover)
// ko Business Game team play par map kiya gaya hai.

const GAME_RULES = {
  en: [
    'Play as a Team is for Business Game only — not the Blue Tick door challenge.',
    'Create or join a squad, then tap Play to open Business Game with your squad.',
    'Business Game: property trading on India/World boards, upgrades, auctions, loans, cards.',
    'Up to 4 players per match (humans + AI). Formats: Quick (10), Classic (25), Empire (50) rounds.',
    'Anyone in the squad can start a match — the whole team shares progress and rewards.',
    'Miss 1 day of team play → soft warning only. Miss a 2nd day → hard penalty (progress freeze / strike risk).',
    'Freeze sticks cover hard miss days first (protect team streak and progress).',
    'Daily bonus (once/day): +1 freeze stick + 1 hour ad-free when you complete a team match day.',
    'Milestones (team matches completed): 10 → +1h ad-free · 25 → +2h · 50 → +6h · 100 → special badge + 24h ad-free.',
    'Share WhatsApp or Instagram to recover progress after a miss (1 share = 1 recoverable day).',
    'Referral install with your squad link = +7 freeze sticks for the team.',
    'Streak: play at least 1 Business Game match on consecutive days. Level scales with completed matches.',
    'Daily Game rules also apply in spirit: fair play, no cheating, respect teammates, complete daily goals when shown.',
    'Team/Group: shared squad card. Join needs approval. Multi-squad OK; inactive squads can get strikes.',
  ],
  hg: [
    'Play as a Team sirf Business Game ke liye hai — Blue Tick door challenge ke liye nahi.',
    'Squad create/join karo, phir Play dabao → Business Game squad ke saath khulega.',
    'Business Game: India/World board pe property trading, upgrades, auctions, loans, cards.',
    'Match me max 4 players (human + AI). Formats: Quick (10), Classic (25), Empire (50) rounds.',
    'Squad me koi bhi match start kar sakta hai — progress aur rewards poori team share karti hai.',
    '1 din team play miss → soft warning. 2nd hard day → penalty (progress freeze / strike risk).',
    'Freeze sticks pehle hard miss days cover karte hain (team streak bachao).',
    'Daily bonus (1x/din): team match day complete → +1 freeze + 1h ad-free.',
    'Milestones (team matches): 10 → +1h · 25 → +2h · 50 → +6h · 100 → badge + 24h ad-free.',
    'WhatsApp/Instagram share se miss ke baad progress recover (1 share = 1 recover day).',
    'Referral install (squad link) = team ko +7 freeze sticks.',
    'Streak: har din kam se kam 1 Business Game match. Level = completed matches ke hisaab se.',
    'Daily Game rules bhi lagu: fair play, cheating nahi, teammates respect, daily goals complete.',
    'Team/Group: shared squad card. Join pe approval. Multi-squad OK; inactive pe strikes.',
  ],
};

const TEAM_RULES = {
  en: [
    'Team mode: create/join anytime, unlimited members. Anyone plays Business Game — whole team advances. Rewards go to everyone. Leave = you restart at zero for that squad.',
    'Joining needs admin approval. Your request stays pending until the admin accepts.',
    'Admin can remove a member only after 3 strikes. Members can remove the admin only after the admin has 3 strikes.',
    'Admin cannot remove themselves — they must Leave. Admin can be transferred anytime.',
  ],
  hg: [
    'Team mode: kabhi bhi create/join karo, members unlimited. Koi bhi Business Game khele — poori team aage badhti hai. Rewards sabko. Leave = us squad me 0 se restart.',
    'Join karne ke liye admin ki approval chahiye. Request tab tak pending rahegi jab tak admin accept na kare.',
    'Admin kisi member ko 3 strikes ke baad hi hata sakta hai. Members admin ko tabhi hata sakte hain jab admin ke 3 strikes ho.',
    'Admin khud ko remove nahi kar sakta — use Leave karna hoga. Admin kabhi bhi transfer ho sakta hai.',
  ],
};

export function getTeamRules(lang = 'hg') {
  const l = lang === 'en' ? 'en' : 'hg';
  return [...GAME_RULES[l], ...TEAM_RULES[l]];
}
