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
    'Freeze / soft miss: watch an ad when starting from the group, then play.',
  ],
};

export function getBlueTickRules(lang = 'en') {
  // Legacy name — same as full team rules (challenge removed)
  return getTeamRules(lang);
}

export function getTeamRules(lang = 'en') {
  const l = 'en';
  return [...BUSINESS_GAME_RULES[l], ...TEAM_RULES[l]];
}

export function getGroupCreateRules(lang = 'en') {
  return getTeamRules(lang);
}
