import * as SecureStore from 'expo-secure-store';
import api from '../api/client';

export const DAY = 86400000;
export const PENALTY = 5;
export const DOORS_PER_LEVEL = 100;

const key = (userId) => `doors_${userId}`;

// `pending`: the newest open door's task is not done yet, so the next door stays shut.
// Every full 24h without a new door closes 5 doors. A completed level never closes mid-level after finish.
function applyPenalty(p, now = Date.now()) {
  if (p.opened >= DOORS_PER_LEVEL || !p.opened) return p;
  if (!p.lastAt) return p;
  const missed = Math.floor((now - p.lastAt) / DAY);
  if (missed < 1) return p;
  return {
    ...p,
    opened: Math.max(0, p.opened - missed * PENALTY),
    pending: false,
    lastAt: p.lastAt + missed * DAY,
  };
}

function normalize(raw) {
  const base = {
    level: Math.max(1, Number(raw?.level) || 1),
    opened: Math.min(DOORS_PER_LEVEL, Math.max(0, Number(raw?.opened) || 0)),
    pending: !!raw?.pending,
    lastAt: Number(raw?.lastAt) || 0,
    themeColor: String(raw?.themeColor || ''),
    completed: false,
    canChangeTheme: false,
    themes: raw?.themes || [],
    justCompletedLevel: !!raw?.justCompletedLevel,
    previousLevel: raw?.previousLevel ?? null,
  };
  const p = applyPenalty(base);
  p.completed = p.opened >= DOORS_PER_LEVEL && !p.pending;
  p.canChangeTheme = p.level > 1 || p.opened >= DOORS_PER_LEVEL;
  return p;
}

async function loadLocal(userId) {
  const raw = await SecureStore.getItemAsync(key(userId));
  const saved = raw ? JSON.parse(raw) : { level: 1, opened: 0, lastAt: 0, pending: false, themeColor: '' };
  return normalize(saved);
}

async function saveLocal(userId, next) {
  const toStore = {
    level: next.level,
    opened: next.opened,
    pending: next.pending,
    lastAt: next.lastAt,
    themeColor: next.themeColor || '',
  };
  await SecureStore.setItemAsync(key(userId), JSON.stringify(toStore));
  return normalize(next);
}

/** Load progress. When logged in, prefer server and keep local in sync. */
export async function loadProgress(userId) {
  if (!userId) return normalize({ level: 1, opened: 0 });
  const local = await loadLocal(userId);
  try {
    // One-time migrate device progress if server is behind
    await api.post('/doors/sync', {
      level: local.level,
      opened: local.opened,
      pending: local.pending,
      lastAt: local.lastAt,
    });
    const { data } = await api.get('/doors/progress');
    const remote = normalize(data);
    await saveLocal(userId, remote);
    return remote;
  } catch (_) {
    return local;
  }
}

export async function openNextDoor(userId) {
  if (!userId) throw new Error('Login required');
  try {
    const { data } = await api.post('/doors/open');
    const next = normalize(data);
    await saveLocal(userId, next);
    return next;
  } catch (e) {
    const msg = e.response?.data?.message || e.message;
    // Offline fallback: still allow local progress
    const p = await loadLocal(userId);
    if (p.pending) throw new Error(msg || 'Pehle pichhla task poora karein. Finish the current task first.');
    if (p.opened >= DOORS_PER_LEVEL) throw new Error(msg || 'Level complete.');
    const opened = Math.min(DOORS_PER_LEVEL, p.opened + 1);
    return saveLocal(userId, { ...p, opened, pending: true, lastAt: Date.now() });
  }
}

/** Returns null when `day` is not the door waiting to be finished. */
export async function completeDoor(userId, day) {
  if (!userId) return null;
  try {
    const { data } = await api.post('/doors/complete', { day });
    const next = normalize(data);
    await saveLocal(userId, next);
    return next;
  } catch (e) {
    const p = await loadLocal(userId);
    if (!p.pending || p.opened !== day) return null;
    const finishedLevel = day === DOORS_PER_LEVEL;
    if (finishedLevel) {
      return saveLocal(userId, {
        ...p,
        level: p.level + 1,
        opened: 0,
        pending: false,
        lastAt: Date.now(),
        justCompletedLevel: true,
        previousLevel: p.level,
      });
    }
    return saveLocal(userId, {
      ...p,
      pending: false,
      lastAt: Date.now(),
      completed: false,
    });
  }
}

export async function setThemeColor(userId, color) {
  if (!userId) throw new Error('Login required');
  try {
    const { data } = await api.post('/doors/theme', { color });
    const next = normalize(data);
    await saveLocal(userId, next);
    return next;
  } catch (e) {
    const p = await loadLocal(userId);
    if (!p.canChangeTheme) throw e;
    return saveLocal(userId, { ...p, themeColor: color || '' });
  }
}
