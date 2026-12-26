export const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://prompt-foundry-nine.vercel.app/api';
// Set this to move only the game requests to another server (Render). They run on the business-game service.
export const GAME_API_URL = process.env.EXPO_PUBLIC_GAME_API_URL || 'https://prompt-foundry.onrender.com/api';
// Short links live at the site root (/r/<id>, /s/<code>), without the /api part.
export const SHORT_BASE = API_URL.replace(/\/api\/?$/, '');

export const COLORS = {
  bg: '#0E1114',
  bg2: '#14181C',
  card: '#1A1F24',
  cardStrong: '#232930',
  border: '#2F363E',
  primary: '#C9CED4',
  primary2: '#8F98A2',
  onPrimary: '#0E1114',
  text: '#F2F4F5',
  textSecondary: '#CDD2D7',
  muted: '#98A1AB',
  placeholder: '#6C757F',
  danger: '#F0645F',
  success: '#4CC38A',
};

export const GLASS = {
  backgroundColor: '#1A1F24',
  borderColor: '#2F363E',
  borderWidth: 1,
  borderRadius: 20,
};

export const GRADIENT_BG = ['#14181C', '#0E1114'];