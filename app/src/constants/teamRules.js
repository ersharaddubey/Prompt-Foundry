// Blue Tick ke saare rules ab Team section me hain (pehle doorsCopy.js me the).
// Team Hub pe user ko group create/join karne se PEHLE ye rules padhne ko milte hain.

const GAME_RULES = {
  en: [
      'Tap the door with the play icon. An ad is shown and the door opens.',
      'Doors open one by one. Finish each door task in-app (no image generation needed).',
      'You do not need to click the ad. Opened doors can be viewed again without an ad.',
      'Miss 1 day → soft warning only. Miss a 2nd day → 5 doors close per hard day.',
      'Freeze sticks cover hard miss days first (save your doors).',
      'Daily bonus (once/day): +1 freeze stick + 1 hour ad-free.',
      'Milestones: 10 doors → +1h ad-free · 25 → +2h · 50 → +6h · 100 → Blue Tick + 24h ad-free.',
      'Share WhatsApp or Instagram to reopen +5 doors each (1 share = 1 recoverable day).',
      'Referral install with your link = +7 freeze sticks.',
      'Streak: complete at least 1 door on consecutive days. Level = every 100 completed doors.',
      'Finish all 100 doors → permanent Blue Tick. After that, doors no longer close.',
      'Team/Group: shared team card. Join needs approval. Multi-group OK; inactive groups can get strikes.',
  ],
  hg: [
      'Play icon wale door pe tap → ad → door khulega.',
      'Doors ek-ek. Task app me complete (image generate nahi).',
      'Ad click zaroori nahi. Khule doors bina ad ke dekh sakte ho.',
      '1 din miss → soft warning. 2nd hard day → 5 doors band.',
      'Freeze sticks pehle hard miss cover karte hain.',
      'Daily bonus (1x/din): +1 freeze + 1h ad-free.',
      'Milestones: 10 → +1h · 25 → +2h · 50 → +6h · 100 → Blue Tick + 24h ad-free.',
      'WhatsApp/Instagram share = +5 doors each (1 share = 1 recover day).',
      'Referral install = +7 freeze sticks.',
      'Streak: har din kam se kam 1 door. Level = har 100 complete.',
      '100 doors → permanent Blue Tick. Uske baad doors close nahi.',
      'Team/Group: shared card. Join pe approval. Multi-group OK; inactive pe strikes.',
  ],
};

const TEAM_RULES = {
  en: [
    'Team mode: create/join anytime, unlimited members. Anyone plays — whole team advances. Rewards go to everyone. Leave = you restart at zero.',
    'Joining needs admin approval. Your request stays pending until the admin accepts.',
    'Admin can remove a member only after 3 strikes. Members can remove the admin only after the admin has 3 strikes.',
    'Admin cannot remove themselves — they must Leave. Admin can be transferred anytime.',
  ],
  hg: [
    'Team mode: kabhi bhi create/join karo, members unlimited. Koi bhi khele — poori team aage badhti hai. Rewards sabko milte hain. Leave = aap 0 se restart.',
    'Join karne ke liye admin ki approval chahiye. Request tab tak pending rahegi jab tak admin accept na kare.',
    'Admin kisi member ko 3 strikes ke baad hi hata sakta hai. Members admin ko tabhi hata sakte hain jab admin ke 3 strikes ho.',
    'Admin khud ko remove nahi kar sakta — use Leave karna hoga. Admin kabhi bhi transfer ho sakta hai.',
  ],
};

export function getTeamRules(lang = 'hg') {
  const l = lang === 'en' ? 'en' : 'hg';
  return [...GAME_RULES[l], ...TEAM_RULES[l]];
}
