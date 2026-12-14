import FriendRequest from '../models/FriendRequest.js';

export async function friendIds(userId) {
  const rows = await FriendRequest.find({ status: 'accepted', $or: [{ from: userId }, { to: userId }] }).select('from to').lean();
  return rows.map((r) => (String(r.from) === String(userId) ? r.to : r.from));
}

// Everyone I blocked or who blocked me.
export async function blockedIds(userId) {
  const rows = await FriendRequest.find({ status: 'blocked', $or: [{ from: userId }, { to: userId }] }).select('from to').lean();
  return rows.map((r) => (String(r.from) === String(userId) ? r.to : r.from));
}
