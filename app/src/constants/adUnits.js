// AdMob ad unit IDs (AdMob console se).
const id = (unit) => `ca-app-pub-5742548275511042/${unit}`;

export const AD_UNITS = {
  banner: id('9837394621'),
  appOpen: id('2585590564'),
  interstitial: id('8943327384'),
  // Neeche wale abhi app me dikhte nahi.
  native: id('5205739843'),
  rewarded: id('2527605618'),
  rewardedInterstitial: id('4948242051'),
};
