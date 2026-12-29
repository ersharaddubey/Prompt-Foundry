import * as SecureStore from 'expo-secure-store';

export const SQUADS_PER_THEME = 5;

// bg = table, board = board centre, accent = borders. Order = unlock order.
// 20 colours x 5 styles = 100 themes, plus Classic. Order = unlock order.
const COLOURS = [
  ['Emerald', 155], ['Royal', 268], ['Sunset', 16], ['Ocean', 196], ['Gold', 44],
  ['Ruby', 350], ['Sapphire', 222], ['Jade', 170], ['Violet', 284], ['Amber', 32],
  ['Rose', 335], ['Lagoon', 184], ['Forest', 125], ['Indigo', 245], ['Copper', 24],
  ['Orchid', 305], ['Lime', 85], ['Crimson', 4], ['Sky', 208], ['Olive', 64],
];
// [style, table saturation, table light, board light, accent light]
const STYLES = [
  ['', 60, 9, 17, 64], ['Night', 45, 5, 11, 58], ['Neon', 90, 8, 15, 60],
  ['Pastel', 35, 14, 24, 80], ['Royale', 70, 12, 22, 70],
];

export const GAME_THEMES = [
  { id: 'classic', name: 'Classic', bg: '#081326', board: '#10223b', accent: '#e6b35f' },
  ...STYLES.flatMap(([style, sat, bg, board, accent]) => COLOURS.map(([colour, hue]) => ({
    id: `${colour}-${style || 'base'}`.toLowerCase(),
    name: `${colour} ${style}`.trim(),
    bg: `hsl(${hue}, ${sat}%, ${bg}%)`,
    board: `hsl(${hue}, ${sat}%, ${board}%)`,
    accent: `hsl(${(hue + 40) % 360}, 85%, ${accent}%)`,
  }))),
];

export const isUnlocked = (index, playedSquads) => playedSquads >= index * SQUADS_PER_THEME;

export async function loadGameTheme() {
  try {
    const id = await SecureStore.getItemAsync('gameTheme');
    return GAME_THEMES.find((t) => t.id === id) || null;
  } catch (_) {
    return null;
  }
}

export const saveGameTheme = (id) => SecureStore.setItemAsync('gameTheme', id);

export function themeCss(t) {
  if (!t || t.id === 'classic') return '';
  return `<style>:root,body{background:${t.bg}!important}`
    + `.board-center{background:${t.board}!important}`
    + `.board-grid,.panel{border-color:${t.accent}!important}`
    + `.panel{background:${t.board}!important}</style>`;
}
