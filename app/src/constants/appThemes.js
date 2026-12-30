// 100 app-wide themes: Classic + 33 palettes x 3 materials (Liquid Glass, Neon Aurora, 3D Clay).
import * as SecureStore from 'expo-secure-store';

const PALETTES = [
  ['Emerald', 155], ['Royal', 268], ['Sunset', 16], ['Ocean', 196], ['Gold', 44], ['Ruby', 350],
  ['Sapphire', 222], ['Jade', 170], ['Violet', 284], ['Amber', 32], ['Rose', 335], ['Lagoon', 184],
  ['Forest', 125], ['Indigo', 245], ['Copper', 24], ['Orchid', 305], ['Lime', 85], ['Crimson', 4],
  ['Sky', 208], ['Olive', 64], ['Coral', 10], ['Teal', 178], ['Plum', 295], ['Mint', 145],
  ['Cobalt', 232], ['Peach', 20], ['Berry', 322], ['Aqua', 190], ['Mango', 38], ['Iris', 256],
  ['Cherry', 342], ['Moss', 100], ['Galaxy', 275],
];

const CLASSIC = {
  id: 'classic', name: 'Classic', style: 'classic',
  bg: '#081326', board: '#10223b', accent: '#e6b35f',
  colors: {
    bg: '#0E1114', bg2: '#14181C', card: '#1A1F24', cardStrong: '#232930', border: '#2F363E',
    primary: '#C9CED4', primary2: '#8F98A2', onPrimary: '#0E1114', text: '#F2F4F5',
    textSecondary: '#CDD2D7', muted: '#98A1AB', placeholder: '#6C757F', danger: '#F0645F', success: '#4CC38A',
  },
  surface: {}, radius: 1, glow: [],
};

const hsl = (h, s, l, a = 1) => `hsla(${h % 360}, ${s}%, ${l}%, ${a})`;

const MATERIALS = {
  glass: (h) => ({
    label: 'Glass', radius: 1.45,
    bg: hsl(h, 42, 11), card: hsl(0, 0, 100, 0.11), strong: hsl(h, 35, 22), border: hsl(0, 0, 100, 0.28),
    surface: {
      borderWidth: 1, borderColor: hsl(0, 0, 100, 0.3),
      boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.35), 0px 10px 24px rgba(0,0,0,0.28)',
    },
    glow: [hsl(h, 85, 55), hsl(h + 70, 80, 55), hsl(h + 200, 80, 45)],
  }),
  neon: (h) => ({
    label: 'Neon', radius: 0.65,
    bg: hsl(h, 45, 4), card: hsl(h, 40, 10, 0.88), strong: hsl(h, 38, 14), border: hsl(h, 90, 62, 0.75),
    surface: {
      borderWidth: 1.5, borderColor: hsl(h, 90, 62, 0.85),
      boxShadow: `0px 0px 14px ${hsl(h, 95, 60, 0.45)}`,
    },
    glow: [hsl(h, 90, 32), hsl(h + 90, 80, 34), hsl(h + 250, 80, 34)],
  }),
  // A dark clay, so the white text used across the app stays readable.
  clay: (h) => ({
    label: 'Clay', radius: 1.8,
    bg: hsl(h, 28, 15), card: hsl(h, 26, 24), strong: hsl(h, 26, 30), border: hsl(h, 26, 32),
    surface: {
      borderWidth: 0,
      boxShadow: 'inset 4px 5px 10px rgba(255,255,255,0.13), inset -5px -6px 12px rgba(0,0,0,0.3), 6px 9px 18px rgba(0,0,0,0.38)',
    },
    glow: [hsl(h, 45, 32), hsl(h + 45, 45, 30), hsl(h + 180, 35, 26)],
  }),
};

function build([palette, hue], style) {
  const m = MATERIALS[style](hue);
  const primary = hsl(hue + 25, 90, 74);
  return {
    id: `${palette}-${style}`.toLowerCase(),
    name: `${palette} ${m.label}`,
    style,
    // bg, board and accent also colour the City Empire game board
    bg: m.bg, board: m.strong, accent: primary,
    colors: {
      ...CLASSIC.colors,
      bg: m.bg, bg2: m.strong, card: m.card, cardStrong: m.strong, border: m.border,
      primary, primary2: hsl(hue + 25, 60, 58), onPrimary: hsl(hue, 45, 10),
    },
    surface: m.surface, radius: m.radius, glow: m.glow,
  };
}

// Order = unlock order. Materials alternate so early unlocks look different.
export const APP_THEMES = [
  CLASSIC,
  ...PALETTES.flatMap((p) => ['glass', 'neon', 'clay'].map((style) => build(p, style))),
];

function readSaved() {
  try {
    const id = SecureStore.getItem('gameTheme');
    return APP_THEMES.find((t) => t.id === id) || CLASSIC;
  } catch (_) {
    return CLASSIC;
  }
}

// Read once, before any screen builds its styles. Changing theme reloads the app.
export const THEME = readSaved();
