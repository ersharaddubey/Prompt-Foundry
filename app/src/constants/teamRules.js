// Team Hub + group create: Blue Tick (original) + Business Game + Team admin rules.
// Group banane se PEHLE user ko ye rules dikhte hain.

const BLUE_TICK_RULES = {
  en: [
    'Blue Tick challenge: tap the door with the play icon. An ad is shown and the door opens.',
    'Doors open one by one. Finish each door task in-app (no image generation needed).',
    'You do not need to click the ad. Opened doors can be viewed again without an ad.',
    'Miss 1 day → soft warning only. Miss a 2nd day → 5 doors close per hard day.',
    'Freeze sticks cover hard miss days first (save your doors / team progress).',
    'Daily bonus (once/day): +1 freeze stick + 1 hour ad-free.',
    'Milestones: 10 → +1h ad-free · 25 → +2h · 50 → +6h · 100 → Blue Tick + 24h ad-free.',
    'Share WhatsApp or Instagram to reopen +5 doors each (1 share = 1 recoverable day).',
    'Referral install with your link = +7 freeze sticks (solo progress and active squad).',
    'Streak: complete at least 1 door / 1 team Business Game match on consecutive days.',
    'Level = every 100 completed doors or team matches.',
    'Finish all 100 doors → permanent Blue Tick. After that, doors no longer close.',
  ],
  hg: [
    'Blue Tick: play icon wale door pe tap → ad → door khulega.',
    'Doors ek-ek. Task app me complete (image generate nahi).',
    'Ad click zaroori nahi. Khule doors bina ad ke dekh sakte ho.',
    '1 din miss → soft warning. 2nd hard day → 5 doors band.',
    'Freeze sticks pehle hard miss cover karte hain (doors / team progress).',
    'Daily bonus (1x/din): +1 freeze + 1h ad-free.',
    'Milestones: 10 → +1h · 25 → +2h · 50 → +6h · 100 → Blue Tick + 24h ad-free.',
    'WhatsApp/Instagram share = +5 doors each (1 share = 1 recover day).',
    'Referral install = +7 freeze sticks (solo aur active squad dono).',
    'Streak: har din kam se kam 1 door ya 1 team Business Game match.',
    'Level = har 100 complete doors / team matches.',
    '100 doors → permanent Blue Tick. Uske baad doors close nahi.',
  ],
};

const BUSINESS_GAME_RULES = {
  en: [
    'Play as a Team is for Business Game — squad Play opens Business Game (not only doors).',
    'Business Game: India/World boards, property trading, upgrades, auctions, loans, cards.',
    'Up to 4 players per match (humans + AI). Formats: Quick (10), Classic (25), Empire (50) rounds.',
    'Anyone in the squad can play — whole team shares progress and rewards.',
    'Team match day updates shared streak, milestones and protects against idle miss penalties.',
  ],
  hg: [
    'Play as a Team Business Game ke liye hai — squad Play Business Game kholta hai.',
    'Business Game: India/World board, property trading, upgrades, auctions, loans, cards.',
    'Match me max 4 players (human + AI). Quick / Classic / Empire rounds.',
    'Squad me koi bhi khele — progress aur rewards poori team share karti hai.',
    'Team match day se shared streak, milestones aur miss-penalty protection milti hai.',
  ],
};

const TEAM_RULES = {
  en: [
    'Team/Group: shared squad card. Create/join anytime, unlimited members.',
    'Joining needs admin approval. Request stays pending until admin accepts.',
    'Admin can remove a member only after 3 strikes. Members can remove admin only after admin has 3 strikes.',
    'Admin cannot remove themselves — they must Leave. Admin can be transferred anytime.',
    'Leave squad = you restart at zero for that squad. Squad keeps its progress.',
    'Multi-squad OK; inactive members can get strikes on hard miss days.',
    'Fair play: no cheating, respect teammates, complete daily goals when shown.',
  ],
  hg: [
    'Team/Group: shared squad card. Kabhi bhi create/join, members unlimited.',
    'Join ke liye admin approval. Request pending jab tak admin accept na kare.',
    'Admin member ko 3 strikes ke baad hata sakta hai. Members admin ko tabhi jab admin ke 3 strikes ho.',
    'Admin khud ko remove nahi kar sakta — Leave karna hoga. Admin transfer kabhi bhi.',
    'Leave = us squad me 0 se restart. Squad ka progress rehta hai.',
    'Multi-squad OK; inactive members ko hard miss pe strikes mil sakte hain.',
    'Fair play: cheating nahi, teammates respect, daily goals complete.',
  ],
};

export function getBlueTickRules(lang = 'hg') {
  const l = lang === 'en' ? 'en' : 'hg';
  return [...BLUE_TICK_RULES[l]];
}

export function getTeamRules(lang = 'hg') {
  const l = lang === 'en' ? 'en' : 'hg';
  return [...BLUE_TICK_RULES[l], ...BUSINESS_GAME_RULES[l], ...TEAM_RULES[l]];
}

/** Group create screen: Blue Tick + team admin (full set). */
export function getGroupCreateRules(lang = 'hg') {
  return getTeamRules(lang);
}
