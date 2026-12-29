// Default / featured squad brand — UI me squad ke upar "Mystic Titans".
export const DEFAULT_SQUAD_NAME = 'Mystic Titans';
export const SQUAD_BRAND = 'Mystic Titans';

// Anonymous Gen-Z squad names (server list se match). Creator ka asli naam kabhi use nahi.
const ADJ = ['Mystic', 'Neon', 'Glitch', 'Cosmic', 'Sneaky', 'Chill', 'Turbo', 'Pixel', 'Savage', 'Lowkey', 'Hyper', 'Vibe', 'Cyber', 'Rogue', 'Sigma', 'Lunar', 'Spicy', 'Zen', 'Atomic', 'Ghost'];
const NOUN = ['Titans', 'Pandas', 'Wolves', 'Vibes', 'Ninjas', 'Legends', 'Goblins', 'Rebels', 'Squad', 'Gang', 'Crew', 'Phoenix', 'Vikings', 'Falcons', 'Memers', 'Gamers', 'Mavericks', 'Nomads', 'Sharks', 'Dragons'];

export function randomSquadName() {
  // Pehli suggestion hamesha featured brand
  if (Math.random() < 0.35) return DEFAULT_SQUAD_NAME;
  const a = ADJ[Math.floor(Math.random() * ADJ.length)];
  const b = NOUN[Math.floor(Math.random() * NOUN.length)];
  return `${a} ${b}`;
}

export function cleanSquadName(raw) {
  return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 30);
}
