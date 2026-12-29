// Team Hub + Business Game squad rules (Blue Tick / Daily Game challenges removed).

const BUSINESS_GAME_RULES = {
  en: [
    'Play as a Squad is for Business Game only.',
    'Create or join a squad, then tap Play to open Business Game with your squad.',
    'Business Game: property trading on India/World boards, upgrades, auctions, loans, cards.',
    'Up to 4 players per match (humans + AI). Formats: Quick (10), Classic (25), Empire (50) rounds.',
    'Anyone in the squad can play — the whole team shares progress and rewards.',
    'Miss 1 day of team play → soft warning only. Miss a 2nd day → hard penalty (progress / strike risk).',
    'Freeze sticks cover hard miss days first (protect team streak and progress).',
    'Daily bonus (once/day): +1 freeze stick + 1 hour ad-free when you complete a team match day.',
    'Milestones (team matches): 10 → +1h ad-free · 25 → +2h · 50 → +6h · 100 → badge + 24h ad-free.',
    'Share WhatsApp or Instagram to recover progress after a miss (1 share = 1 recoverable day).',
    'Referral install with your squad link = +7 freeze sticks for the team.',
    'Streak: play at least 1 Business Game match on consecutive days.',
  ],
  hg: [
    'Play as a Squad sirf Business Game ke liye hai.',
    'Squad create/join karo, phir Play dabao → Business Game.',
    'Business Game: India/World board, property trading, upgrades, auctions, loans, cards.',
    'Match me max 4 players (human + AI). Quick / Classic / Empire rounds.',
    'Squad me koi bhi khele — progress aur rewards poori team share karti hai.',
    '1 din team play miss → soft warning. 2nd hard day → penalty (progress / strike risk).',
    'Freeze sticks pehle hard miss cover karte hain.',
    'Daily bonus (1x/din): team match day → +1 freeze + 1h ad-free.',
    'Milestones (team matches): 10 → +1h · 25 → +2h · 50 → +6h · 100 → badge + 24h ad-free.',
    'WhatsApp/Instagram share se miss ke baad recover (1 share = 1 recover day).',
    'Referral install (squad link) = team ko +7 freeze sticks.',
    'Streak: har din kam se kam 1 Business Game match.',
  ],
};

const TEAM_RULES = {
  en: [
    'Team/Group: shared squad card. Create unlimited squads; each squad has up to 4 members.',
    'Joining needs admin approval. Request stays pending until admin accepts.',
    'Admin can remove a member only after 3 strikes. Members can remove admin only after admin has 3 strikes.',
    'Admin cannot remove themselves — they must Leave. Admin can be transferred anytime.',
    'Leave squad = you restart at zero for that squad. Squad keeps its progress.',
    'Multi-squad OK; inactive members can get strikes on hard miss days.',
    'Two people can be together in only one squad.',
    'Fair play: no cheating, respect teammates.',
    'Freeze / soft miss: group start pe ad dekhna hoga, phir game.',
  ],
  hg: [
    'Team/Group: shared squad card. Unlimited squads banao; har squad me max 4 log.',
    'Join ke liye admin approval. Request pending jab tak admin accept na kare.',
    'Admin member ko 3 strikes ke baad hata sakta hai. Members admin ko tabhi jab admin ke 3 strikes ho.',
    'Admin khud ko remove nahi kar sakta — Leave. Admin transfer kabhi bhi.',
    'Leave = us squad me 0 se restart. Squad ka progress rehta hai.',
    'Multi-squad OK; inactive pe hard miss pe strikes.',
    'Do log sirf ek hi squad me saath reh sakte hain.',
    'Fair play: cheating nahi, teammates respect.',
    'Freeze / soft miss: group start pe ad, phir game.',
  ],
};

export function getBlueTickRules(lang = 'hg') {
  // Legacy name — same as full team rules (challenge removed)
  return getTeamRules(lang);
}

export function getTeamRules(lang = 'hg') {
  const l = lang === 'en' ? 'en' : 'hg';
  return [...BUSINESS_GAME_RULES[l], ...TEAM_RULES[l]];
}

export function getGroupCreateRules(lang = 'hg') {
  return getTeamRules(lang);
}
