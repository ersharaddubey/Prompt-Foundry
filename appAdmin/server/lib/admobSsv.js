import crypto from 'crypto';

const KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';
let cache = { at: 0, keys: [] };

async function fetchKeys() {
  if (Date.now() - cache.at > 3600000) {
    const res = await fetch(KEYS_URL);
    if (!res.ok) throw new Error('AdMob keys unavailable');
    cache = { at: Date.now(), keys: (await res.json()).keys };
  }
  return cache.keys;
}

// query: callback ki raw query string. Sahi ho to params, warna null.
export async function verifySsv(query, getKeys = fetchKeys) {
  const end = query.indexOf('&signature=');
  if (end < 0) return null;
  const params = new URLSearchParams(query);
  const key = (await getKeys()).find((k) => String(k.keyId) === params.get('key_id'));
  if (!key) return null;
  const ok = crypto.verify('sha256', Buffer.from(decodeURIComponent(query.slice(0, end))), key.pem,
    Buffer.from(params.get('signature'), 'base64url'));
  // Sirf signed hisse ki values lo.
  return ok ? new URLSearchParams(query.slice(0, end)) : null;
}
