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

export function timeLeft(expiresAt) {
  const ms = Math.max(0, new Date(expiresAt).getTime() - Date.now());
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h ? `${h}h left` : `${m}m left`;
}
