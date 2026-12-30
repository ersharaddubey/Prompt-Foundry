export const AD_PROVIDERS = ['crossindie', 'adtogether', 'admob'];
export const AD_PLACEMENTS = [
  'game', 'home', 'favorites', 'community', 'generate', 'history', 'editor', 'team',
  'detail', 'profile', 'profiletools', 'stories', 'gallery', 'follow', 'notifications',
  'themes', 'hidden', 'help', 'about', 'login', 'forgot', 'call',
];
export const ADMOB_UNIT_ID = /^ca-app-pub-\d{16}\/\d{10}$/;

// Sirf jaani hui jagah aur network rakho; baaki default par chalenge.
export const cleanPlacements = (input) => Object.fromEntries(
  AD_PLACEMENTS.filter((p) => [...AD_PROVIDERS, 'off'].includes(input?.[p])).map((p) => [p, input[p]]),
);

// Screen band karne par interstitial (tabs, game, call, login me nahi).
export const INTERSTITIAL_PLACES = [
  'detail', 'favorites', 'community', 'gallery', 'follow', 'history', 'editor', 'themes',
  'hidden', 'stories', 'profiletools', 'team', 'help', 'about',
];
// Banner ki jagah Native ad (game board me jagah nahi hai).
export const NATIVE_PLACES = AD_PLACEMENTS.filter((p) => p !== 'game');
export const pickPlaces = (allowed, input) => allowed.filter((p) => Array.isArray(input) && input.includes(p));
