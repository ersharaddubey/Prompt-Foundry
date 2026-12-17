// Stale-while-revalidate: show the last saved response at once, then replace it with fresh data.
import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'react-native';
import api from './client';
import { thumb } from '../utils/thumb';

const DIR = `${FileSystem.cacheDirectory}api-v1/`;
const memory = new Map();
let generation = 0;

const fileFor = (key) => `${DIR}${encodeURIComponent(key).replace(/%/g, '_')}.json`;

async function read(key) {
  if (memory.has(key)) return memory.get(key);
  try {
    const data = JSON.parse(await FileSystem.readAsStringAsync(fileFor(key)));
    memory.set(key, data);
    return data;
  } catch (_) {
    return undefined;
  }
}

async function write(key, data) {
  memory.set(key, data);
  try {
    await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {});
    await FileSystem.writeAsStringAsync(fileFor(key), JSON.stringify(data));
  } catch (_) {}
}

// apply() runs with the saved copy first (if any) and again with the server reply.
// A failed request is silent when a saved copy is already on screen.
export async function cachedGet(url, { params, scope = 'public' } = {}, apply) {
  const key = `${scope}|${url}|${JSON.stringify(params || {})}`;
  const started = generation;
  const saved = await read(key);
  if (saved !== undefined && started === generation) apply(saved);
  try {
    const { data } = await api.get(url, { params });
    if (started !== generation) return;
    await write(key, data);
    apply(data);
  } catch (error) {
    if (saved === undefined || error.response?.status === 401) throw error;
  }
}

export async function clearCache() {
  generation += 1;
  memory.clear();
  await FileSystem.deleteAsync(DIR, { idempotent: true }).catch(() => {});
}

const warm = (list, width) => (list || []).slice(0, 12).forEach((item) => {
  if (item?.imageUrl) Image.prefetch(thumb(item.imageUrl, width)).catch(() => {});
});

// Fill the cache in the background so screens open with data already there.
export function prefetch(userId) {
  const quiet = () => {};
  cachedGet('/categories', {}, quiet).catch(quiet);
  cachedGet('/prompts', { params: { page: 1, limit: 20 } }, (d) => warm(d?.prompts, 500)).catch(quiet);
  if (!userId) return;
  cachedGet('/stories', { scope: userId }, quiet).catch(quiet);
  cachedGet('/generate/gallery', { scope: userId, params: { page: 1, limit: 60 } }, (d) => warm(d?.items, 400)).catch(quiet);
  cachedGet('/community/feed', { scope: userId, params: { section: 'trending', page: 1, limit: 12 } }, (d) => warm(d?.items, 800)).catch(quiet);
}
