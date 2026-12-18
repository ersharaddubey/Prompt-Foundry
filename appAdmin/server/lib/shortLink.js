import crypto from 'crypto';

export const SHORT_LINK_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export const CODE_RE = /^[0-9A-Za-z]{5,12}$/;

export function makeCode(length = 7) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

export const hashUrl = (url) => crypto.createHash('sha256').update(url).digest('hex').slice(0, 32);

// Only our own image hosts can be shortened, so this is not an open redirect for anyone's link.
export function allowedHosts(env = process.env) {
  const hosts = new Set(['ik.imagekit.io', 'res.cloudinary.com']);
  const add = (value) => {
    try { hosts.add(new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).hostname.toLowerCase()); } catch (_) {}
  };
  if (env.IMAGEKIT_URL_ENDPOINT) add(env.IMAGEKIT_URL_ENDPOINT);
  String(env.SHORT_LINK_HOSTS || '').split(',').map((x) => x.trim()).filter(Boolean).forEach(add);
  return hosts;
}

// Returns a clean https URL, or '' when it must not be shortened.
export function normalizeShareUrl(raw, hosts = allowedHosts()) {
  const value = String(raw || '').trim();
  if (!value || value.length > 2048) return '';
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.username || u.password) return '';
    if (!hosts.has(u.hostname.toLowerCase())) return '';
    return u.toString();
  } catch (_) {
    return '';
  }
}
