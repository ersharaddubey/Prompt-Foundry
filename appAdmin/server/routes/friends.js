import express from 'express';
import mongoose from 'mongoose';
import User from '../models/User.js';
import FriendRequest from '../models/FriendRequest.js';
import { protect } from '../middleware/auth.js';
import { sendExpoPush } from '../lib/push.js';
import { blockedIds } from '../lib/friends.js';

const router = express.Router();
router.use(protect);

const FIELDS = 'name profileId avatar'; // never expose email or push tokens
const pairOf = (a, b) => [String(a), String(b)].sort().join(':');
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error('Friends error:', e.message);
  res.status(500).json({ message: 'Something went wrong. Please try again.' });
});

async function notify(userId, title, body) {
  try {
    const user = await User.findById(userId).select('pushTokens');
    await sendExpoPush(user?.pushTokens || [], { title, body, data: { screen: 'friends' } });
  } catch (e) {
    console.error('Friend push failed:', e.message);
  }
}

// Friends, received requests and sent requests
router.get('/', wrap(async (req, res) => {
  const me = String(req.user._id);
  const rows = await FriendRequest.find({ $or: [{ from: me }, { to: me }] })
    .sort({ updatedAt: -1 }).populate('from to', FIELDS).lean();
  const out = { friends: [], incoming: [], sent: [], blocked: [] };
  for (const r of rows) {
    if (!r.from || !r.to) continue;
    const mine = String(r.from._id) === me;
    const item = { requestId: r._id, user: mine ? r.to : r.from };
    if (r.status === 'blocked') {
      if (mine) out.blocked.push(item); // the blocked person is not told
    } else {
      out[r.status === 'accepted' ? 'friends' : mine ? 'sent' : 'incoming'].push(item);
    }
  }
  res.json(out);
}));

// Search by Profile ID (prefix, min 3 characters)
router.get('/search', wrap(async (req, res) => {
  const q = String(req.query.q || '').toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 24);
  if (q.length < 3) return res.json([]);
  const users = await User.find({
    profileId: { $regex: `^${q.replace(/\./g, '\\.')}` },
    _id: { $ne: req.user._id, $nin: await blockedIds(req.user._id) },
  }).select(FIELDS).limit(15).lean();
  res.json(users);
}));

router.post('/request/:userId', wrap(async (req, res) => {
  const me = req.user._id;
  const to = req.params.userId;
  if (!mongoose.isValidObjectId(to) || String(me) === to || !(await User.exists({ _id: to }))) {
    return res.status(400).json({ message: 'User not found' });
  }
  const pair = pairOf(me, to);

  // They already asked me: adding them back accepts it.
  const accepted = await FriendRequest.findOneAndUpdate(
    { pair, from: to, status: 'pending' }, { status: 'accepted' }, { new: true }
  );
  if (accepted) {
    await notify(to, 'Request accepted', `${req.user.name} is now your friend`);
    return res.json({ status: 'accepted' });
  }

  try {
    await FriendRequest.create({ from: me, to, pair });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ message: 'Already friends or request sent' });
    throw e;
  }
  await notify(to, 'New friend request', `${req.user.name} sent you a friend request`);
  res.status(201).json({ status: 'pending' });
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
  res.json({ status: 'blocked' });
}));

// Only the receiver can accept
router.post('/:id/accept', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Request not found' });
  const row = await FriendRequest.findOneAndUpdate(
    { _id: req.params.id, to: req.user._id, status: 'pending' }, { status: 'accepted' }, { new: true }
  );
  if (!row) return res.status(404).json({ message: 'Request not found' });
  await notify(row.from, 'Request accepted', `${req.user.name} accepted your friend request`);
  res.json({ status: 'accepted' });
}));

// Reject, cancel, remove friend or unblock (only the blocker can unblock)
router.delete('/:id', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Not found' });
  const me = req.user._id;
  const row = await FriendRequest.findOneAndDelete({ _id: req.params.id, $or: [{ from: me }, { to: me, status: { $ne: 'blocked' } }] });
  if (!row) return res.status(404).json({ message: 'Not found' });
  res.json({ success: true });
}));

export default router;
