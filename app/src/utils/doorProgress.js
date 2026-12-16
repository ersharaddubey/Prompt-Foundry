import * as SecureStore from 'expo-secure-store';

export const DAY = 86400000;
export const PENALTY = 5;
const key = (userId) => `doors_${userId}`;

// `pending`: the newest open door's task is not done yet, so the next door stays shut.
// Every full 24h without a new door closes 5 doors. A completed run never closes.
function applyPenalty(p, now = Date.now()) {
  if (p.completed || !p.opened) return p;
  const missed = Math.floor((now - p.lastAt) / DAY);
  if (missed < 1) return p;
  return { ...p, opened: Math.max(0, p.opened - missed * PENALTY), pending: false, lastAt: p.lastAt + missed * DAY };
}

// Stored on this phone only. Move to the server before the blue tick is shown to other users.
export async function loadProgress(userId) {
  const raw = await SecureStore.getItemAsync(key(userId));
  const saved = raw ? JSON.parse(raw) : { opened: 0, lastAt: 0, completed: false };
  return applyPenalty(saved);
}

async function save(userId, next) {
  await SecureStore.setItemAsync(key(userId), JSON.stringify(next));
  return next;
}

export async function openNextDoor(userId) {
  const p = await loadProgress(userId);
  if (p.pending) throw new Error('Pehle pichhla task poora karein. Finish the current task first.');
  const opened = Math.min(100, p.opened + 1);
  return save(userId, { opened, lastAt: Date.now(), pending: true, completed: p.completed });
}

// Returns null when `day` is not the door waiting to be finished.
export async function completeDoor(userId, day) {
  const p = await loadProgress(userId);
  if (!p.pending || p.opened !== day) return null;
  return save(userId, { ...p, pending: false, lastAt: Date.now(), completed: p.completed || day === 100 });
}
