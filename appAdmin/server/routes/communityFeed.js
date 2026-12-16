import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import CommunityPost from '../models/CommunityPost.js';
import CommunityComment from '../models/CommunityComment.js';
import Follow from '../models/Follow.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { blockedIds } from '../lib/follow.js';
import { visibleMatch } from '../lib/seedCommunity.js';

// Instagram-style community feed: five sections, comments, saves and remixes.
// Mounted on /api/community before the original community router, which keeps
// working unchanged (GET /, POST /, /mine, /:id/like, /:id/report).
const router = express.Router();
const { ObjectId } = mongoose.Types;

const DAY = 24 * 60 * 60 * 1000;
const SECTIONS = ['trending', 'liked', 'new', 'today', 'featured'];
const TRENDING_WINDOW_DAYS = 30; // older posts never trend
const NEW_CREATOR_DAYS = 14;
const FEATURED_LIMIT = 12;
// Mild boost so higher Blue Tick levels surface slightly more when engagement is close.
// Level 1 = 1.0x, Level 2 = 1.05x, Level 5 = 1.20x (capped).
const blueTickMultiplier = (level) => 1 + Math.min(0.25, Math.max(0, ((level || 1) - 1) * 0.05));

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error('Community feed error:', e.message);
  res.status(500).json({ message: 'Something went wrong. Please try again.' });
});

// Signed-in is optional here: it only decides whether liked / saved / following are filled in.
const optionalAuth = async (req, _res, next) => {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    try {
      const decoded = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('_id isBlocked').lean();
      if (user && !user.isBlocked) req.viewer = user._id;
    } catch (_) { /* treat as signed out */ }
  }
  next();
};

const toInt = (value, fallback, min, max) => Math.min(max, Math.max(min, parseInt(value, 10) || fallback));
const isId = (value) => mongoose.isValidObjectId(value);

// Counts and viewer flags. Old posts have no saves / commentCount / remixCount, so every field has a default.
const countStages = (viewer) => {
  const likes = { $ifNull: ['$likes', []] };
  const saves = { $ifNull: ['$saves', []] };
  return [
    {
      $addFields: {
        likeCount: { $size: likes },
        saveCount: { $size: saves },
        commentCount: { $ifNull: ['$commentCount', 0] },
        remixCount: { $ifNull: ['$remixCount', 0] },
        liked: viewer ? { $in: [viewer, likes] } : false,
        saved: viewer ? { $in: [viewer, saves] } : false,
      },
    },
    {
      $addFields: {
        engagement: {
          $add: ['$likeCount', { $multiply: ['$commentCount', 2] }, { $multiply: ['$remixCount', 3] }, { $multiply: ['$saveCount', 1.5] }],
        },
      },
    },
  ];
};

// Lookup creator blueTickLevel so Trending of the Day can weight genuine engagers who finished challenges.
const withCreatorLevelStage = () => ({
  $lookup: {
    from: User.collection.name,
    localField: 'creator',
    foreignField: '_id',
    pipeline: [{ $project: { blueTickLevel: 1 } }],
    as: '_bt',
  },
});

// Fresh posts with engagement rise; the score decays with age (hot-ranking).
// Multiplied lightly by Blue Tick level so Challenge completers surface when engagement is close.
const trendingStage = () => ({
  $addFields: {
    trendScore: {
      $multiply: [
        {
          $divide: [
            '$engagement',
            { $pow: [{ $add: [{ $divide: [{ $subtract: [new Date(), '$createdAt'] }, 3600000] }, 2] }, 1.3] },
          ],
        },
        {
          $add: [
            1,
            {
              $min: [
                0.25,
                { $multiply: [{ $subtract: [{ $ifNull: [{ $arrayElemAt: ['$_bt.blueTickLevel', 0] }, 1] }, 1] }, 0.05] },
              ],
            },
          ],
        },
      ],
    },
  },
});

// Today ranking: pure engagement x mild blue-tick multiplier (Trending of the Day).
const todayRankStage = () => ({
  $addFields: {
    dayScore: {
      $multiply: [
        '$engagement',
        {
          $add: [
            1,
            {
              $min: [
                0.25,
                { $multiply: [{ $subtract: [{ $ifNull: [{ $arrayElemAt: ['$_bt.blueTickLevel', 0] }, 1] }, 1] }, 0.05] },
              ],
            },
          ],
        },
      ],
    },
  },
});

// Only what the app needs. Never sends the like / save / report / remix lists (they hold user ids).
const creatorStages = () => [
  { $project: { likes: 0, saves: 0, reports: 0, remixers: 0, openReports: 0, generatedImage: 0, moderatedAt: 0, trendScore: 0, dayScore: 0, _bt: 0 } },
  {
    $lookup: {
      from: User.collection.name,
      localField: 'creator',
      foreignField: '_id',
      pipeline: [{ $project: { name: 1, avatar: 1, profileId: 1, blueTickLevel: 1, themeColor: 1 } }],
      as: 'creator',
    },
  },
  { $unwind: '$creator' },
];

async function creatorRows({ type, blocked, limit }) {
  const match = { status: 'approved', $and: [visibleMatch(null)] };
  if (blocked.length) match.creator = { $nin: blocked };
  const pipeline = [
    { $match: match },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$creator',
        postCount: { $sum: 1 },
        likeCount: { $sum: { $size: { $ifNull: ['$likes', []] } } },
        commentCount: { $sum: { $ifNull: ['$commentCount', 0] } },
        remixCount: { $sum: { $ifNull: ['$remixCount', 0] } },
        firstAt: { $min: '$createdAt' },
        cover: { $first: '$imageUrl' }, // latest image
      },
    },
    {
      $lookup: {
        from: User.collection.name,
        localField: '_id',
        foreignField: '_id',
        pipeline: [{ $project: { blueTickLevel: 1 } }],
        as: '_bt',
      },
    },
    {
      $addFields: {
        score: {
          $multiply: [
            { $add: ['$likeCount', { $multiply: ['$commentCount', 2] }, { $multiply: ['$remixCount', 3] }, { $multiply: ['$postCount', 2] }] },
            {
              $add: [
                1,
                {
                  $min: [
                    0.25,
                    { $multiply: [{ $subtract: [{ $ifNull: [{ $arrayElemAt: ['$_bt.blueTickLevel', 0] }, 1] }, 1] }, 0.05] },
                  ],
                },
              ],
            },
          ],
        },
      },
    },
  ];
  if (type === 'new') pipeline.push({ $match: { firstAt: { $gte: new Date(Date.now() - NEW_CREATOR_DAYS * DAY) } } }, { $sort: { firstAt: -1 } });
  else pipeline.push({ $sort: { score: -1, firstAt: 1 } });
  pipeline.push({ $limit: limit });
  const rows = await CommunityPost.aggregate(pipeline);
  const users = await User.find({ _id: { $in: rows.map((r) => r._id) } }).select('name avatar profileId blueTickLevel themeColor').lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));
  return rows.filter((r) => byId.has(String(r._id))).map((r) => ({ ...r, ...byId.get(String(r._id)), _id: r._id }));
}

async function viewerContext(viewer) {
  if (!viewer) return { blocked: [] };
  return { blocked: await blockedIds(viewer) };
}

async function listPosts({ match, sort, viewer, page, limit, rank, needLevel }) {
  const pipeline = [
    { $match: match },
    ...countStages(viewer),
    ...(needLevel ? [withCreatorLevelStage()] : []),
    ...(rank ? [rank] : []),
    { $sort: sort },
    { $skip: (page - 1) * limit },
    { $limit: limit + 1 },
    ...creatorStages(),
  ];
  const rows = await CommunityPost.aggregate(pipeline);
  return { items: rows.slice(0, limit), hasMore: rows.length > limit };
}

// People strip: featured (best performing creators) or new (first post in the last 14 days).
router.get('/creators', optionalAuth, wrap(async (req, res) => {
  const type = req.query.type === 'new' ? 'new' : 'featured';
  const limit = toInt(req.query.limit, FEATURED_LIMIT, 1, 30);
  const { blocked } = await viewerContext(req.viewer);
  const rows = await creatorRows({ type, blocked, limit });
  let following = new Set();
  if (req.viewer && rows.length) {
    const links = await Follow.find({ follower: req.viewer, following: { $in: rows.map((r) => r._id) } }).select('following').lean();
    following = new Set(links.map((l) => String(l.following)));
  }
  res.json({
    items: rows.map((r) => ({
      _id: r._id, name: r.name, avatar: r.avatar, profileId: r.profileId,
      postCount: r.postCount, likeCount: r.likeCount, remixCount: r.remixCount, cover: r.cover,
      blueTickLevel: r.blueTickLevel || 1,
      isFollowing: following.has(String(r._id)), isSelf: !!req.viewer && String(req.viewer) === String(r._id),
    })),
  });
}));

// section = trending | liked | new | today | featured. creator=<id> shows one creator's posts, newest first.
// "today" is Trending of the Day: highest genuine engagement in the last 24h, mildly weighted by Blue Tick level.
router.get('/feed', optionalAuth, wrap(async (req, res) => {
  const section = SECTIONS.includes(req.query.section) ? req.query.section : 'trending';
  const page = toInt(req.query.page, 1, 1, 100);
  const limit = toInt(req.query.limit, 12, 1, 30);
  const viewer = req.viewer || null;
  const { blocked } = await viewerContext(viewer);
  const blockedSet = new Set(blocked.map(String));
  const match = { status: 'approved', $and: [] };
  let sort = { createdAt: -1 };
  let rank = null;
  let needLevel = false;

  if (req.query.creator) {
    if (!isId(req.query.creator) || blockedSet.has(String(req.query.creator))) return res.json({ items: [], page, hasMore: false, section });
    match.creator = new ObjectId(String(req.query.creator));
    match.$and.push(visibleMatch(null));
  } else {
    if (blocked.length) match.creator = { $nin: blocked };
    // Seed posts only show in the tab they were planned for, and only inside their time window.
    match.$and.push(visibleMatch(section));
    if (section === 'trending') {
      match.createdAt = { $gte: new Date(Date.now() - TRENDING_WINDOW_DAYS * DAY) };
      rank = trendingStage();
      sort = { trendScore: -1, createdAt: -1 };
      needLevel = true;
    } else if (section === 'liked') {
      sort = { likeCount: -1, createdAt: -1 };
    } else if (section === 'today') {
      match.createdAt = { $gte: new Date(Date.now() - DAY) };
      rank = todayRankStage();
      sort = { dayScore: -1, createdAt: -1 };
      needLevel = true;
    } else if (section === 'new' || section === 'featured') {
      const rows = await creatorRows({ type: section, blocked, limit: section === 'new' ? 30 : FEATURED_LIMIT });
      match.$and.push({ $or: [{ creator: { $in: rows.map((r) => r._id) } }, { isSeed: true }] });
      if (section === 'featured') sort = { engagement: -1, createdAt: -1 };
    }
  }

  const { items, hasMore } = await listPosts({ match, sort, viewer, page, limit, rank, needLevel });
  res.json({ items, page, hasMore, section });
}));

router.get('/saved', protect, wrap(async (req, res) => {
  const page = toInt(req.query.page, 1, 1, 100);
  const limit = toInt(req.query.limit, 12, 1, 30);
  const blocked = await blockedIds(req.user._id);
  const match = { status: 'approved', saves: req.user._id };
  if (blocked.length) match.creator = { $nin: blocked };
  const { items, hasMore } = await listPosts({ match, sort: { createdAt: -1 }, viewer: req.user._id, page, limit });
  res.json({ items, page, hasMore });
}));

router.post('/:id/save', protect, wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid community post.' });
  const post = await CommunityPost.findOne({ _id: req.params.id, status: 'approved' }).select('saves').lean();
  if (!post) return res.status(404).json({ message: 'Community post not found.' });
  const saved = !(post.saves || []).some((id) => String(id) === String(req.user._id));
  const fresh = await CommunityPost.findOneAndUpdate(
    { _id: req.params.id },
    saved ? { $addToSet: { saves: req.user._id } } : { $pull: { saves: req.user._id } },
    { new: true, projection: { saves: 1 } },
  ).lean();
  res.json({ saved, saveCount: fresh?.saves?.length || 0 });
}));

// Remix hands back the prompt for the Generate screen. Each person counts once per post and not on their own post.
router.post('/:id/remix', protect, wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid community post.' });
  const post = await CommunityPost.findOne({ _id: req.params.id, status: 'approved' }).select('promptText creator remixCount').lean();
  if (!post) return res.status(404).json({ message: 'Community post not found.' });
  let remixCount = post.remixCount || 0;
  if (String(post.creator) !== String(req.user._id)) {
    const done = await CommunityPost.updateOne(
      { _id: post._id, remixers: { $ne: req.user._id } },
      { $addToSet: { remixers: req.user._id }, $inc: { remixCount: 1 } },
    );
    if (done.modifiedCount) remixCount += 1;
  }
  res.json({ postId: post._id, promptText: post.promptText, remixCount });
}));

router.get('/:id/comments', optionalAuth, wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid community post.' });
  const page = toInt(req.query.page, 1, 1, 100);
  const limit = toInt(req.query.limit, 30, 1, 50);
  const post = await CommunityPost.findOne({ _id: req.params.id, status: 'approved' }).select('creator commentCount').lean();
  if (!post) return res.status(404).json({ message: 'Community post not found.' });
  const { blocked } = await viewerContext(req.viewer);
  const query = { post: post._id };
  if (blocked.length) query.user = { $nin: blocked };
  const rows = await CommunityComment.find(query)
    .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit + 1)
    .populate('user', 'name avatar profileId').lean();
  const me = req.viewer ? String(req.viewer) : '';
  const isOwner = !!me && String(post.creator) === me;
  res.json({
    items: rows.slice(0, limit).filter((c) => c.user).map((c) => ({
      _id: c._id, text: c.text, createdAt: c.createdAt, user: c.user,
      mine: !!me && String(c.user._id) === me,
      canDelete: isOwner || (!!me && String(c.user._id) === me),
    })),
    page, hasMore: rows.length > limit, total: post.commentCount || 0,
  });
}));

router.post(
  '/:id/comments',
  protect,
  rateLimit({ name: 'community-comment', max: 20, windowMs: 10 * 60 * 1000, key: (req) => String(req.user?._id || req.ip) }),
  wrap(async (req, res) => {
    if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid community post.' });
    const text = String(req.body?.text || '').trim().slice(0, 300);
    if (!text) return res.status(400).json({ message: 'Write a comment first.' });
    const post = await CommunityPost.findOne({ _id: req.params.id, status: 'approved' }).select('_id').lean();
    if (!post) return res.status(404).json({ message: 'Community post not found.' });
    const created = await CommunityComment.create({ post: post._id, user: req.user._id, text });
    const updated = await CommunityPost.findOneAndUpdate({ _id: post._id }, { $inc: { commentCount: 1 } }, { new: true, projection: { commentCount: 1 } }).lean();
    res.status(201).json({
      comment: {
        _id: created._id, text: created.text, createdAt: created.createdAt, mine: true, canDelete: true,
        user: { _id: req.user._id, name: req.user.name, avatar: req.user.avatar, profileId: req.user.profileId },
      },
      commentCount: updated?.commentCount || 1,
    });
  }),
);

// The comment's author or the post's creator can remove a comment.
router.delete('/:id/comments/:commentId', protect, wrap(async (req, res) => {
  if (!isId(req.params.id) || !isId(req.params.commentId)) return res.status(400).json({ message: 'Invalid comment.' });
  const [post, comment] = await Promise.all([
    CommunityPost.findById(req.params.id).select('creator commentCount').lean(),
    CommunityComment.findOne({ _id: req.params.commentId, post: req.params.id }).lean(),
  ]);
  if (!post || !comment) return res.status(404).json({ message: 'Comment not found.' });
  const me = String(req.user._id);
  if (String(comment.user) !== me && String(post.creator) !== me) return res.status(403).json({ message: 'You cannot delete this comment.' });
  const removed = await CommunityComment.deleteOne({ _id: comment._id });
  let commentCount = post.commentCount || 0;
  if (removed.deletedCount) {
    const updated = await CommunityPost.findOneAndUpdate({ _id: post._id, commentCount: { $gt: 0 } }, { $inc: { commentCount: -1 } }, { new: true, projection: { commentCount: 1 } }).lean();
    commentCount = updated?.commentCount ?? 0;
  }
  res.json({ success: true, commentCount });
}));

export default router;
