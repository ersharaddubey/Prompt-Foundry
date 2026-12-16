import * as SecureStore from 'expo-secure-store';

export const DAY = 86400000;
export const PENALTY = 5;
const key = (userId) => `doors_${userId}`;

// Every full 24h without a new door closes 5 doors. A completed run never closes.
function applyPenalty(p, now = Date.now()) {
  if (p.completed || !p.opened) return p;
  const missed = Math.floor((now - p.lastAt) / DAY);
  if (missed < 1) return p;
  return { ...p, opened: Math.max(0, p.opened - missed * PENALTY), lastAt: p.lastAt + missed * DAY };
}

// Stored on this phone only. Move to the server before the blue tick is shown to other users.
export async function loadProgress(userId) {
  const raw = await SecureStore.getItemAsync(key(userId));
  const saved = raw ? JSON.parse(raw) : { opened: 0, lastAt: 0, completed: false };
  return applyPenalty(saved);
}

export async function openNextDoor(userId) {
  const p = await loadProgress(userId);
  const opened = Math.min(100, p.opened + 1);
  const next = { opened, lastAt: Date.now(), completed: p.completed || opened === 100 };
  await SecureStore.setItemAsync(key(userId), JSON.stringify(next));
  return next;
}
