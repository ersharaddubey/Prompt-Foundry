import { LOGIN_ERROR } from '../lib/messages.js';

// In-memory per IP limit: DB par load daale bina flood rokta hai (per instance).
const WINDOW_MS = 60 * 1000;
const MAX = Number(process.env.FLOOD_LIMIT_PER_MINUTE) || 600;
const hits = new Map();
let slot = 0;

export function floodGuard(req, res, next) {
  // Render game server saare tokens ek hi IP se yahan check karta hai.
  if (req.path === '/api/auth/me') return next();
  const now = Math.floor(Date.now() / WINDOW_MS);
  if (now !== slot) {
    slot = now;
    hits.clear();
  }
  const count = (hits.get(req.ip) || 0) + 1;
  hits.set(req.ip, count);
  if (count <= MAX) return next();
  res.set('Retry-After', '60');
  const message = req.path === '/api/auth/login' ? LOGIN_ERROR : 'Too many requests. Please try again later.';
  return res.status(429).json({ message });
}
