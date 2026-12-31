// Reward settings set from the admin panel. 0 = that reward is off.
export const REWARD_DEFAULTS = { rewardLimitPoints: 10, rewardLimitInterstitial: 2, costAdfree: 1, costFreeze: 2, costTheme: 5 };

export const rewardSettings = (doc) => Object.fromEntries(Object.entries(REWARD_DEFAULTS).map(([key, fallback]) => {
  const n = doc?.[key] === '' || doc?.[key] == null ? NaN : Number(doc[key]);
  return [key, Number.isInteger(n) && n >= 0 && n <= 1000 ? n : fallback];
}));
