/**
 * City Empire (Business Game) endpoints.
 *
 * CLIENT_URL  – web client opened inside the app WebView
 * API_URL     – game API (Socket.IO + REST). After server merge this can
 *               point at the same host as EXPO_PUBLIC_API_URL with a path
 *               prefix, e.g. https://prompt-foundry-nine.vercel.app/api/city-empire
 *
 * Override at build time:
 *   EXPO_PUBLIC_BUSINESS_GAME_URL
 *   EXPO_PUBLIC_BUSINESS_GAME_API_URL
 */

export const BUSINESS_GAME_URL =
  process.env.EXPO_PUBLIC_BUSINESS_GAME_URL ||
  'https://city-empire-beta.vercel.app';

export const BUSINESS_GAME_API_URL =
  process.env.EXPO_PUBLIC_BUSINESS_GAME_API_URL ||
  'https://city-empire-beta.vercel.app/api';
