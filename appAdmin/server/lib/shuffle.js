import crypto from 'node:crypto';

// Same seed = same order, so pages never repeat. New seed = new order.
export function shuffleIds(ids, seed) {
  return ids
    .map((id) => ({ id, rank: crypto.createHash('md5').update(`${seed}:${id}`).digest('hex') }))
    .sort((a, b) => a.rank.localeCompare(b.rank))
    .map((x) => x.id);
}
