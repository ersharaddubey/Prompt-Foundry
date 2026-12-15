import Follow from '../models/Follow.js';
import FriendRequest from '../models/FriendRequest.js';

// People I follow.
export async function followingIds(userId) {
  const rows = await Follow.find({ follower: userId }).select('following').lean();
  return rows.map((r) => r.following);
}

// People who follow me.
export async function followerIds(userId) {
  const rows = await Follow.find({ following: userId }).select('follower').lean();
  return rows.map((r) => r.follower);
}

// Everyone I blocked or who blocked me. Blocks are stored in the FriendRequest collection.
export async function blockedIds(userId) {
  const rows = await FriendRequest.find({ status: 'blocked', $or: [{ from: userId }, { to: userId }] }).select('from to').lean();
  return rows.map((r) => (String(r.from) === String(userId) ? r.to : r.from));
}
