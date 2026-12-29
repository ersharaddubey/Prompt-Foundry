// Ek hi data ke liye 500 request aayein to DB se sirf ek baar fetch (har server instance me).
const store = new Map();
const MAX_KEYS = 200;

export function cached(key, ttlMs, load) {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  if (store.size >= MAX_KEYS) store.delete(store.keys().next().value);
  // Promise hi cache hota hai, isliye saath aayi requests usi ka wait karti hain.
  const value = load().catch((e) => {
    store.delete(key);
    throw e;
  });
  store.set(key, { value, expires: Date.now() + ttlMs });
  return value;
}

export const clearCache = () => store.clear();
