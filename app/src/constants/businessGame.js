/**
 * Prompt Foundry (Business Game) endpoints.
 *
 * Client + API live on the same Render service.
 * Override at EAS / local build time if needed:
 *
 *   EXPO_PUBLIC_BUSINESS_GAME_URL      → WebView page (game UI)
 *   EXPO_PUBLIC_BUSINESS_GAME_API_URL  → REST + Socket base (same host + /api)
 */
export const BUSINESS_GAME_URL =
  process.env.EXPO_PUBLIC_BUSINESS_GAME_URL ||
  'https://prompt-foundry.onrender.com';

export const BUSINESS_GAME_API_URL =
  process.env.EXPO_PUBLIC_BUSINESS_GAME_API_URL ||
  'https://prompt-foundry.onrender.com/api';
