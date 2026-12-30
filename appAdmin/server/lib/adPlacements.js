export const AD_PROVIDERS = ['crossindie', 'adtogether', 'admob'];
export const AD_PLACEMENTS = ['game', 'home', 'favorites', 'community', 'generate', 'history', 'editor', 'team', 'other'];
export const ADMOB_UNIT_ID = /^ca-app-pub-\d{16}\/\d{10}$/;

// Sirf jaani hui jagah aur network rakho; baaki default par chalenge.
export const cleanPlacements = (input) => Object.fromEntries(
  AD_PLACEMENTS.filter((p) => AD_PROVIDERS.includes(input?.[p])).map((p) => [p, input[p]]),
);
