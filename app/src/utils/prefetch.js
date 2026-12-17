import api from '../api/client';
import { setCached, userKey } from './cache';

const MIN_GAP = 2 * 60 * 1000;
let last = { userId: null, at: 0 };

const grab = (url, params, key, pick = (d) => d) =>
  api.get(url, { params }).then(({ data }) => setCached(key, pick(data))).catch(() => {});

// Baaki screens ka data background me pehle hi le aata hai (Home khud load karta hai).
export function prefetchAll(userId, { force = false } = {}) {
  if (!force && last.userId === (userId || '') && Date.now() - last.at < MIN_GAP) return;
  last = { userId: userId || '', at: Date.now() };

  grab('/styles', undefined, 'styles', (d) => d?.items || []);
  grab('/community/feed', { section: 'trending', page: 1, limit: 12 }, userKey(userId, 'community:feed:trending'));
  grab('/community/creators', { type: 'featured', limit: 12 }, 'creators:featured', (d) => d?.items || []);
  grab('/community/creators', { type: 'new', limit: 12 }, 'creators:new', (d) => d?.items || []);

  if (!userId) return;
  grab('/generate/gallery', { page: 1, limit: 60 }, userKey(userId, 'gallery'), (d) => d?.items || []);
  grab('/user/favorites', undefined, userKey(userId, 'favorites'), (d) => (Array.isArray(d) ? d : []));
}
