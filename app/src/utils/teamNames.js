// Anonymous Gen-Z squad names (server ke list se match). Creator ka asli naam kabhi use nahi hota.
const ADJ = ['Neon', 'Glitch', 'Cosmic', 'Sneaky', 'Chill', 'Turbo', 'Pixel', 'Mystic', 'Savage', 'Lowkey', 'Hyper', 'Vibe', 'Cyber', 'Rogue', 'Sigma', 'Lunar', 'Spicy', 'Zen', 'Atomic', 'Ghost'];
const NOUN = ['Pandas', 'Wolves', 'Vibes', 'Ninjas', 'Legends', 'Goblins', 'Rebels', 'Squad', 'Gang', 'Crew', 'Phoenix', 'Vikings', 'Falcons', 'Titans', 'Memers', 'Gamers', 'Mavericks', 'Nomads', 'Sharks', 'Dragons'];

export function randomSquadName() {
  const a = ADJ[Math.floor(Math.random() * ADJ.length)];
  const b = NOUN[Math.floor(Math.random() * NOUN.length)];
  return `${a} ${b}`;
}

export function cleanSquadName(raw) {
  return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 30);
}
