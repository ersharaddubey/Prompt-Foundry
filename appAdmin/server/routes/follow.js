import express from 'express';
import mongoose from 'mongoose';
import User from '../models/User.js';
import HiddenSideProgress from '../models/HiddenSideProgress.js';
import DoorProgress from '../models/DoorProgress.js';
import Follow from '../models/Follow.js';
import FriendRequest from '../models/FriendRequest.js';
import { protect } from '../middleware/auth.js';
import { notifyUser } from '../lib/push.js';
import { blockedIds } from '../lib/follow.js';

const router = express.Router();
router.use(protect);

const FIELDS = 'name profileId avatar'; // never expose email or push tokens
const LIST_LIMIT = 500;
const pairOf = (a, b) => [String(a), String(b)].sort().join(':');
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error('Follow error:', e.message);
  res.status(500).json({ message: 'Something went wrong. Please try again.' });
});

const notify = (userId, title, body) => notifyUser(userId, { title, body, data: { screen: 'follow' } });

// Valid, existing, different user that is not blocked either way. Same answer for every
// failure so a blocked person cannot tell they were blocked.
async function targetUser(req) {
  const me = req.user._id;
  const to = req.params.userId;
  if (!mongoose.isValidObjectId(to) || String(me) === to) return null;
  if (!(await User.exists({ _id: to }))) return null;
  const blocked = (await blockedIds(me)).map(String);
  return blocked.includes(to) ? null : to;
}

// Follower count of each listed user: Map of id -> count.
async function followerCounts(ids) {
  const rows = await Follow.aggregate([{ $match: { following: { $in: ids } } }, { $group: { _id: '$following', n: { $sum: 1 } } }]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}

// Counts for the profile header
router.get('/summary', wrap(async (req, res) => {
  const me = req.user._id;
  const [followers, following] = await Promise.all([
    Follow.countDocuments({ following: me }),
    Follow.countDocuments({ follower: me }),
  ]);
  res.json({ followers, following });
}));

// Followers, following and blocked lists for the Follow screen
router.get('/', wrap(async (req, res) => {
  const me = req.user._id;
  const [followerRows, followingRows, blockRows, followerCount, followingCount] = await Promise.all([
    Follow.find({ following: me }).sort({ createdAt: -1 }).limit(LIST_LIMIT).populate('follower', FIELDS).lean(),
    Follow.find({ follower: me }).sort({ createdAt: -1 }).limit(LIST_LIMIT).populate('following', FIELDS).lean(),
    FriendRequest.find({ status: 'blocked', from: me }).sort({ updatedAt: -1 }).populate('to', FIELDS).lean(),
    Follow.countDocuments({ following: me }),
    Follow.countDocuments({ follower: me }),
  ]);
  const iFollow = new Set(followingRows.map((r) => String(r.following?._id)));
  res.json({
    counts: { followers: followerCount, following: followingCount },
    followers: followerRows.filter((r) => r.follower).map((r) => ({ user: r.follower, iFollow: iFollow.has(String(r.follower._id)) })),
    following: followingRows.filter((r) => r.following).map((r) => ({ user: r.following })),
    blocked: blockRows.filter((r) => r.to).map((r) => ({ requestId: r._id, user: r.to })),
  });
}));

// Registered accounts ranked by level, then days active, then team match progress.
// ?active=1 keeps only people seen in the last 7 days. 30 per page, public fields only.
router.get('/users', wrap(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const size = 30;
  const hidden = [req.user._id, ...(await blockedIds(req.user._id))].map((id) => new mongoose.Types.ObjectId(String(id)));
  const filter = { _id: { $nin: hidden }, isBlocked: { $ne: true } };
  if (req.query.active === '1') filter.lastActiveAt = { $gte: new Date(Date.now() - 7 * 86400000) };
  const stat = (Model, field, as, fallback) => [
    { $lookup: { from: Model.collection.name, localField: '_id', foreignField: 'user', as: 'row' } },
    { $set: { [as]: { $ifNull: [{ $first: `$row.${field}` }, fallback] } } },
  ];
  const [users, total] = await Promise.all([
    User.aggregate([
      { $match: filter },
      { $project: { name: 1, profileId: 1, avatar: 1, activeDays: { $ifNull: ['$activeDays', 0] } } },
      ...stat(HiddenSideProgress, 'level', 'level', 1),
      ...stat(DoorProgress, 'totalCompleted', 'doors', 0),
      { $sort: { level: -1, activeDays: -1, doors: -1, _id: -1 } },
      { $skip: (page - 1) * size },
      { $limit: size },
      { $project: { row: 0 } },
    ]).allowDiskUse(true),
    User.countDocuments(filter),
  ]);
  const mine = await Follow.find({ follower: req.user._id, following: { $in: users.map((u) => u._id) } }).select('following').lean();
  const iFollow = new Set(mine.map((r) => String(r.following)));
  const counts = await followerCounts(users.map((u) => u._id));
  res.json({ users: users.map((u) => ({ ...u, followers: counts.get(String(u._id)) || 0, isFollowing: iFollow.has(String(u._id)) })), total, hasMore: page * size < total });
}));

// Search by Profile ID (prefix, min 3 characters)
router.get('/search', wrap(async (req, res) => {
  const q = String(req.query.q || '').toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 24);
  if (q.length < 3) return res.json([]);
  const users = await User.find({
    profileId: { $regex: `^${q.replace(/\./g, '\\.')}` },
    _id: { $ne: req.user._id, $nin: await blockedIds(req.user._id) },
  }).select(FIELDS).limit(15).lean();
  const mine = await Follow.find({ follower: req.user._id, following: { $in: users.map((u) => u._id) } }).select('following').lean();
  const iFollow = new Set(mine.map((r) => String(r.following)));
  const counts = await followerCounts(users.map((u) => u._id));
  res.json(users.map((u) => ({ ...u, followers: counts.get(String(u._id)) || 0, isFollowing: iFollow.has(String(u._id)) })));
}));

router.post('/block/:userId', wrap(async (req, res) => {
  const me = req.user._id;
  const to = req.params.userId;
  if (!mongoose.isValidObjectId(to) || String(me) === to || !(await User.exists({ _id: to }))) {
    return res.status(400).json({ message: 'User not found' });
  }
  try {
    await FriendRequest.findOneAndUpdate(
      { pair: pairOf(me, to), status: { $ne: 'blocked' } },
      { from: me, to, status: 'blocked' },
      { upsert: true }
    );
  } catch (e) {
    if (e.code !== 11000) throw e; // already blocked
  }
  // Blocking cuts the follow in both directions.
  await Follow.deleteMany({ $or: [{ follower: me, following: to }, { follower: to, following: me }] });
  res.json({ status: 'blocked' });
}));

// Unblock (only the person who blocked can unblock)
router.delete('/block/:requestId', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.requestId)) return res.status(404).json({ message: 'Not found' });
  const row = await FriendRequest.findOneAndDelete({ _id: req.params.requestId, from: req.user._id, status: 'blocked' });
  if (!row) return res.status(404).json({ message: 'Not found' });
  res.json({ success: true });
}));

// Remove someone from my followers
router.delete('/followers/:userId', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.userId)) return res.status(404).json({ message: 'Not found' });
  await Follow.deleteOne({ follower: req.params.userId, following: req.user._id });
  res.json({ success: true });
}));

// Follow
router.post('/:userId', wrap(async (req, res) => {
  const to = await targetUser(req);
  if (!to) return res.status(400).json({ message: 'User not found' });
  try {
    await Follow.create({ follower: req.user._id, following: to });
  } catch (e) {
    if (e.code === 11000) return res.json({ status: 'following' }); // already following
    throw e;
  }
  await notify(to, 'New follower', `${req.user.name} started following you`);
  res.status(201).json({ status: 'following' });
}));

// Unfollow
router.delete('/:userId', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.userId)) return res.status(404).json({ message: 'Not found' });
  await Follow.deleteOne({ follower: req.user._id, following: req.params.userId });
  res.json({ success: true });
}));

export default router;
