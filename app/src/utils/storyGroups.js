// Every image in the API is its own Story "slide". Slides from the same person are shown together as one story.
export const MAX_STORY_IMAGES = 10;

export const ownerIdOf = (item) => String(item?.owner?._id || item?.owner || '');

export function groupStories(items = []) {
  const map = new Map();
  items.forEach((item) => {
    const id = ownerIdOf(item);
    if (!id) return;
    if (!map.has(id)) map.set(id, { ownerId: id, owner: item.owner && typeof item.owner === 'object' ? item.owner : null, slides: [] });
    map.get(id).slides.push(item);
  });
  const groups = [...map.values()];
  groups.forEach((group) => {
    group.slides.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    group.cover = group.slides[0];
    group.latest = group.slides[group.slides.length - 1];
    group.expiresAt = group.slides.reduce((min, s) => (new Date(s.expiresAt) < new Date(min) ? s.expiresAt : min), group.slides[0].expiresAt);
  });
  return groups.sort((a, b) => new Date(b.latest.createdAt) - new Date(a.latest.createdAt));
}

// For the person who posted: every upload (batch) is its own circle.
// For everyone else: all of that person's photos stay together as ONE circle.
export function groupStoriesForViewer(items = [], myId = '') {
  const mine = items.filter((item) => ownerIdOf(item) === String(myId));
  const others = items.filter((item) => ownerIdOf(item) !== String(myId));
  const batches = new Map();
  mine.forEach((item) => {
    const key = item.batchId || `single-${item._id}`;
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(item);
  });
  const ownGroups = [...batches.entries()].map(([key, slides]) => {
    slides.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    return {
      ownerId: String(myId), batchKey: key, owner: slides[0].owner && typeof slides[0].owner === 'object' ? slides[0].owner : null, slides,
      cover: slides[0], latest: slides[slides.length - 1],
      expiresAt: slides.reduce((min, x) => (new Date(x.expiresAt) < new Date(min) ? x.expiresAt : min), slides[0].expiresAt),
    };
  }).sort((a, b) => new Date(b.latest.createdAt) - new Date(a.latest.createdAt));
  // Instagram-style order: people I follow with unseen Stories, then followed but seen, then everyone else (unseen first).
  const rank = (g) => (g.following ? 0 : 2) + (g.seen ? 1 : 0);
  const otherGroups = groupStories(others)
    .map((g) => ({ ...g, batchKey: g.ownerId, following: g.slides.some((x) => x.isFollowing), seen: g.slides.every((x) => x.seen) }))
    .sort((a, b) => rank(a) - rank(b) || new Date(b.latest.createdAt) - new Date(a.latest.createdAt));
  return { ownGroups, otherGroups, all: [...ownGroups, ...otherGroups] };
}

export function timeLeft(expiresAt) {
  const ms = Math.max(0, new Date(expiresAt).getTime() - Date.now());
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h ? `${h}h left` : `${m}m left`;
}
