import * as SecureStore from 'expo-secure-store';
import { APP_THEMES } from './appThemes';

export const SQUADS_PER_THEME = 5;

export const GAME_THEMES = APP_THEMES;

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
