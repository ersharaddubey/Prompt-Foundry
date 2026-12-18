import * as FileSystem from 'expo-file-system/legacy';

// Screens saved data se turant khulti hain, network se baad me update hoti hain.
const DIR = `${FileSystem.documentDirectory}pf-cache/`;
const memory = new Map();
const queues = new Map();
let hydration = null;

const fileFor = (key) => `${DIR}${encodeURIComponent(key)}.json`;
const enqueue = (key, job) => {
  const next = (queues.get(key) || Promise.resolve()).then(job).catch(() => {});
  queues.set(key, next);
  return next;
};

export function hydrateCache() {
  if (!hydration) {
    hydration = (async () => {
      try {
        await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {});
        const names = await FileSystem.readDirectoryAsync(DIR);
        await Promise.all(names.map(async (name) => {
          try {
            const raw = await FileSystem.readAsStringAsync(DIR + name);
            memory.set(decodeURIComponent(name.replace(/\.json$/, '')), JSON.parse(raw));
          } catch (e) { if (__DEV__) console.warn('Cache read failed:', name, e?.message); }
        }));
      } catch (_) {}
    })();
  }
  return hydration;
}

export const getCached = (key) => memory.get(key);

export function setCached(key, data, { persist = true } = {}) {
  if (data === undefined) return;
  memory.set(key, data);
  if (persist) enqueue(key, () => FileSystem.writeAsStringAsync(fileFor(key), JSON.stringify(data)).catch((e) => { if (__DEV__) console.warn('Cache write failed:', key, e?.message); }));
}

export const userKey = (userId, name) => `u:${userId || 'guest'}:${name}`;

export function clearUserCache() {
  for (const key of Array.from(memory.keys())) {
    if (!key.startsWith('u:')) continue;
    memory.delete(key);
    enqueue(key, () => FileSystem.deleteAsync(fileFor(key), { idempotent: true }));
  }
}

export const activeStories = (items) =>
  (items || []).filter((s) => !s.expiresAt || new Date(s.expiresAt).getTime() > Date.now());
