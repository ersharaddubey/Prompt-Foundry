/**
 * City Empire (Business Game) endpoints.
 *
 * After merge: client + API live on the same Render service.
 * Set these at EAS / local build time, or leave defaults once Render URL is stable.
 *
 *   EXPO_PUBLIC_BUSINESS_GAME_URL      → WebView page (game UI)
 *   EXPO_PUBLIC_BUSINESS_GAME_API_URL  → REST + Socket base (usually same host + /api)
 */
export const BUSINESS_GAME_URL =
  process.env.EXPO_PUBLIC_BUSINESS_GAME_URL ||
  'https://city-empire.onrender.com';

export const BUSINESS_GAME_API_URL =
  process.env.EXPO_PUBLIC_BUSINESS_GAME_API_URL ||
  'https://city-empire.onrender.com/api';
