import { Image } from 'expo-image';
import api from '../api/client';
import { setCached, userKey } from './cache';
import { thumb } from './thumb';

const MIN_GAP = 2 * 60 * 1000;
let last = { userId: null, at: 0 };

const grab = (url, params, key, pick = (d) => d, images) =>
  api.get(url, { params }).then(({ data }) => {
    const value = pick(data);
    setCached(key, value);
    // Pehli screen ki photos bhi phone ke disk par rakh lo.
    const urls = (images?.(value) || []).filter(Boolean).slice(0, 12);
    if (urls.length) return Image.prefetch(urls, 'disk');
    return undefined;
  }).catch(() => {});

const list = (d) => (Array.isArray(d) ? d : []);

// Baaki screens ka data background me pehle hi le aata hai (Home khud load karta hai).
export function prefetchAll(userId, { force = false } = {}) {
  if (!force && last.userId === (userId || '') && Date.now() - last.at < MIN_GAP) return;
  last = { userId: userId || '', at: Date.now() };

  grab('/styles', undefined, 'styles', (d) => d?.items || []);
  grab('/community/feed', { section: 'trending', page: 1, limit: 12 }, userKey(userId, 'community:feed:trending'), undefined,
    (d) => d?.items?.map((p) => thumb(p.imageUrl, 800)));
  grab('/community/creators', { type: 'featured', limit: 12 }, 'creators:featured', (d) => d?.items || []);
  grab('/community/creators', { type: 'new', limit: 12 }, 'creators:new', (d) => d?.items || []);

  if (!userId) return;
  grab('/generate/gallery', { page: 1, limit: 60 }, userKey(userId, 'gallery'), (d) => d?.items || []);
  grab('/user/favorites', undefined, userKey(userId, 'favorites'), list, (d) => d.map((p) => thumb(p.imageUrl, 400)));
  grab('/user/notifications', undefined, userKey(userId, 'notifications'), (d) => list(d?.items));
  grab('/follow', undefined, userKey(userId, 'follow'));
}
