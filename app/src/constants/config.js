import { THEME } from './appThemes';

export const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://prompt-foundry-nine.vercel.app/api';
// Set this to move only the game requests to another server (Render). They run on the business-game service.
export const GAME_API_URL = process.env.EXPO_PUBLIC_GAME_API_URL || 'https://prompt-foundry.onrender.com/api';
// Short links live at the site root (/r/<id>, /s/<code>), without the /api part.
export const SHORT_BASE = API_URL.replace(/\/api\/?$/, '');

export const COLORS = THEME.colors;

export const GLASS = {
  backgroundColor: COLORS.card,
  borderColor: COLORS.border,
  borderWidth: 1,
  borderRadius: 20,
  ...THEME.surface,
};

export const GRADIENT_BG = [COLORS.bg2, COLORS.bg];
