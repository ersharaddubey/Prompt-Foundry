import { flushGameDeletions } from '../lib/gameSync.js';
import express from 'express';
import multer from 'multer';
import axios from 'axios';
import ImageKit from 'imagekit';
import crypto from 'crypto';
import mongoose from 'mongoose';
import GeneratedImage from '../models/GeneratedImage.js';
import Story from '../models/Story.js';
import { REASONS, REPORT_LIMIT } from '../lib/report.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { followingIds, followerIds, blockedIds } from '../lib/follow.js';
import { escapeRegex } from '../lib/regex.js';
import { cronOrAdmin } from '../middleware/adminOnly.js';

const router = express.Router();
const phoneImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => file.mimetype?.startsWith('image/') ? cb(null, true) : cb(new Error('Only image files are allowed.')),
});
export const storyCronRouter = express.Router();
let imagekit;
function getImageKit() {
  if (!imagekit) {
    const { IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, IMAGEKIT_URL_ENDPOINT } = process.env;
    if (!IMAGEKIT_PUBLIC_KEY || !IMAGEKIT_PRIVATE_KEY || !IMAGEKIT_URL_ENDPOINT) throw new Error('ImageKit is not configured.');
    imagekit = new ImageKit({ publicKey: IMAGEKIT_PUBLIC_KEY, privateKey: IMAGEKIT_PRIVATE_KEY, urlEndpoint: IMAGEKIT_URL_ENDPOINT });
  }
  return imagekit;
}
function validId(id) { return mongoose.isValidObjectId(id); }
function allowedImageHost(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    const endpoint = process.env.IMAGEKIT_URL_ENDPOINT ? new URL(process.env.IMAGEKIT_URL_ENDPOINT).hostname.toLowerCase() : '';
    return url.startsWith('https://') && (host === endpoint || host === 'ik.imagekit.io' || host.endsWith('.cloudinary.com'));
  } catch (_) { return false; }
}
async function copyStoryImage(sourceUrl, userId) {
  if (!allowedImageHost(sourceUrl)) throw new Error('This Gallery image cannot be copied to Stories storage.');
  const response = await axios.get(sourceUrl, { responseType: 'arraybuffer', timeout: 20000, maxContentLength: 12 * 1024 * 1024 });
  const mime = String(response.headers['content-type'] || '');
  if (!mime.startsWith('image/')) throw new Error('Gallery file is not a valid image.');
  const uploaded = await getImageKit().upload({
    file: Buffer.from(response.data).toString('base64'),
    fileName: `story-${userId}-${Date.now()}-${crypto.randomBytes(5).toString('hex')}.jpg`,
    folder: '/prompt-foundry/stories',
    useUniqueFileName: true,
    tags: ['prompt-foundry', 'story', 'temporary'],
  });
  if (!uploaded?.url || !uploaded?.fileId) throw new Error('ImageKit did not return a temporary Story file ID.');
  return uploaded;
}
async function deleteStoryMedia(story) {
  if (story.storageProvider !== 'imagekit' || !story.storageFileId) throw new Error('Story media deletion metadata is missing.');
  try {
    await getImageKit().deleteFile(story.storageFileId);
  } catch (error) {
    // Make cleanup idempotent: a prior successful delete may have completed before a DB write failed.
    if (error?.statusCode !== 404 && error?.response?.status !== 404) throw error;
  }
}
async function removeStorySafely(story) {
  try {
    await deleteStoryMedia(story);
    await Story.deleteOne({ _id: story._id });
    return true;
  } catch (error) {
    await Story.updateOne({ _id: story._id }, { $set: { cleanupPending: true } }).catch(() => {});
    console.error('Story media cleanup will retry:', story._id, error.message);
    return false;
  }
}

// User picker: only returns minimal public profile fields, never email/password.
router.get('/people', protect, async (req, res) => {
  try {
    const search = String(req.query.search || '').trim().slice(0, 60);
    // Only my followers can be picked as viewers of my Story.
    const filter = { _id: { $in: await followerIds(req.user._id) } };
    if (search) filter.name = { $regex: escapeRegex(search), $options: 'i' };
    const users = await User.find(filter).select('_id name avatar profileId').sort({ name: 1 }).limit(100).lean();
    res.json({ items: users });
  } catch (error) { res.status(500).json({ message: 'Could not load people.' }); }
});

// Create from an image owned by the current user. Original Gallery image is never deleted or modified.
router.post('/', protect, phoneImageUpload.single('image'), async (req, res) => {
  let uploaded;
  try {
    const { imageId, caption = '', audience = 'public' } = req.body || {};
    const batchId = String(req.body?.batchId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    let viewerIds = req.body?.viewerIds || [];
    if (typeof viewerIds === 'string') {
      try { viewerIds = JSON.parse(viewerIds); } catch (_) { return res.status(400).json({ message: 'Invalid selected viewers.' }); }
    }
    if (!['public', 'selected'].includes(audience)) return res.status(400).json({ message: 'Invalid Story audience.' });
    if (!req.file && !validId(imageId)) return res.status(400).json({ message: 'Choose an image from your phone or Prompt Foundry Gallery.' });
    let eligible = [];
    if (audience === 'selected') {
      if (!Array.isArray(viewerIds) || viewerIds.length < 1 || viewerIds.length > 100) return res.status(400).json({ message: 'Select between 1 and 100 viewers.' });
      const ids = [...new Set(viewerIds.map(String))];
      if (!ids.every(validId) || ids.includes(String(req.user._id))) return res.status(400).json({ message: 'Invalid selected viewers.' });
      const followers = new Set((await followerIds(req.user._id)).map(String));
      eligible = ids.filter((id) => followers.has(id));
      if (eligible.length !== ids.length) return res.status(400).json({ message: 'You can share only with your followers.' });
    }
    let sourceUrl = '';
    if (req.file) {
      if (!req.file.mimetype?.startsWith('image/')) return res.status(400).json({ message: 'Choose a valid image file.' });
      const phoneUpload = await getImageKit().upload({
        file: req.file.buffer.toString('base64'),
        fileName: `story-${req.user._id}-${Date.now()}-${crypto.randomBytes(5).toString('hex')}`,
        folder: '/prompt-foundry/stories',
        useUniqueFileName: true,
        tags: ['prompt-foundry', 'story', 'temporary'],
      });
      if (!phoneUpload?.url || !phoneUpload?.fileId) throw new Error('ImageKit did not return the uploaded Story image.');
      uploaded = phoneUpload;
    } else {
      const image = await GeneratedImage.findOne({ _id: imageId, user: req.user._id, isCached: false }).select('imageUrl').lean();
      if (!image) return res.status(404).json({ message: 'Gallery image not found.' });
      uploaded = await copyStoryImage(image.imageUrl, req.user._id);
    }
    const story = await Story.create({
      owner: req.user._id,
      imageUrl: uploaded.url,
      storageProvider: 'imagekit',
      storageFileId: uploaded.fileId,
      storagePath: uploaded.filePath || '',
      batchId,
      caption: String(caption).trim().slice(0, 240),
      audience,
      eligibleViewerIds: eligible,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    res.status(201).json({ item: story });
  } catch (error) {
    if (uploaded?.fileId) await getImageKit().deleteFile(uploaded.fileId).catch(() => {});
    res.status(500).json({ message: 'Could not create Story.' });
  }
});

async function cleanupDueStories(limit = 10) {
  const due = await Story.find({ $or: [{ expiresAt: { $lte: new Date() } }, { cleanupPending: true }] }).sort({ expiresAt: 1 }).limit(limit);
  for (const story of due) await removeStorySafely(story);
}

// A reported Story is hidden from the reporter at once, and from everyone after REPORT_LIMIT reports.
const unreported = (userId) => ({ 'reports.user': { $ne: userId }, openReports: { $not: { $gte: REPORT_LIMIT } } });

// Who may see a Story:
// - the owner always sees their own;
// - 'public' Stories are visible to everyone (followers or not), except across a block;
// - 'selected' Stories only to the chosen followers.
async function storyVisibility(userId) {
  const [following, blocked] = await Promise.all([followingIds(userId), blockedIds(userId)]);
  const notBlocked = blocked.length ? { $nin: blocked } : { $exists: true };
  return {
    $or: [
      { owner: userId },
      { audience: 'public', owner: notBlocked, ...unreported(userId) },
      { audience: 'selected', eligibleViewerIds: userId, owner: blocked.length ? { $in: following, $nin: blocked } : { $in: following }, ...unreported(userId) },
    ],
  };
}

// Active stories visible to this viewer, plus the viewer's own stories.
router.get('/', protect, async (req, res) => {
  try {
    await cleanupDueStories(10);
    const filter = { expiresAt: { $gt: new Date() }, cleanupPending: { $ne: true }, ...(await storyVisibility(req.user._id)) };
    const [rows, following] = await Promise.all([
      Story.find(filter).populate('owner', 'name avatar profileId isBlocked').sort({ createdAt: -1 }).limit(300).lean(),
      followingIds(req.user._id),
    ]);
    const followed = new Set(following.map(String));
    const me = String(req.user._id);
    // Hide Stories of suspended accounts; never expose that flag.
    // Like Instagram: tell the app who I follow and which Stories I have already seen, so it can
    // show followed people first and grey out seen rings. Viewer/liker lists stay private:
    // owners get counts only, everyone else only their own liked/seen state.
    const items = rows.filter((r) => r.owner && (!r.owner.isBlocked || String(r.owner._id) === me)).map((r) => {
      const { isBlocked, ...owner } = r.owner;
      const { viewedBy = [], likedBy = [], eligibleViewerIds, reports, openReports, ...story } = r;
      const mine = String(owner._id) === me;
      const seen = mine || viewedBy.some((id) => String(id) === me);
      const base = { ...story, owner, isFollowing: mine || followed.has(String(owner._id)), seen };
      return mine
        ? { ...base, viewCount: viewedBy.length, likeCount: likedBy.length }
        : { ...base, liked: likedBy.some((id) => String(id) === me) };
    });
    res.json({ items });
  } catch (error) { res.status(500).json({ message: 'Could not load Stories.' }); }
});

// Record a view. Selected-audience Stories are removed as soon as every selected viewer has viewed.
router.post('/:id/view', protect, async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid Story.' });
    const story = await Story.findOne({
      _id: req.params.id,
      expiresAt: { $gt: new Date() },
      cleanupPending: { $ne: true },
      ...(await storyVisibility(req.user._id)),
    });
    if (!story) return res.status(404).json({ message: 'Story is no longer available.' });
    if (String(story.owner) !== String(req.user._id)) {
      await Story.updateOne({ _id: story._id, viewedBy: { $ne: req.user._id } }, { $addToSet: { viewedBy: req.user._id } });
      const refreshed = await Story.findById(story._id);
      story.viewedBy = refreshed?.viewedBy || story.viewedBy;
    }
    const allViewed = story.audience === 'selected' && story.eligibleViewerIds.length > 0 &&
      story.eligibleViewerIds.every((id) => story.viewedBy.some((viewerId) => String(viewerId) === String(id)));
    if (allViewed) await removeStorySafely(story);
    res.json({ viewed: true, removed: allViewed });
  } catch (error) { res.status(500).json({ message: 'Could not mark Story viewed.' }); }
});

// Like / unlike a Story I can see (not my own).
router.post('/:id/like', protect, async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid Story.' });
    const following = await followingIds(req.user._id);
    const story = await Story.findOne({
      _id: req.params.id,
      owner: { $ne: req.user._id, $in: following },
      expiresAt: { $gt: new Date() },
      cleanupPending: { $ne: true },
      $or: [{ audience: 'public' }, { audience: 'selected', eligibleViewerIds: req.user._id }],
    }).select('_id');
    if (!story) return res.status(404).json({ message: 'Story is no longer available.' });
    const liked = req.body?.liked !== false;
    await Story.updateOne({ _id: story._id }, liked ? { $addToSet: { likedBy: req.user._id } } : { $pull: { likedBy: req.user._id } });
    res.json({ liked });
  } catch (error) { res.status(500).json({ message: 'Could not update like.' }); }
});

// Report someone else's Story.
router.post('/:id/report', protect, async (req, res) => {
  try {
    const reason = String(req.body?.reason || '');
    if (!validId(req.params.id) || !REASONS.includes(reason)) return res.status(400).json({ message: 'Invalid report.' });
    const story = await Story.findOne({ _id: req.params.id, ...(await storyVisibility(req.user._id)) }).select('owner');
    if (!story) return res.status(404).json({ message: 'Story is no longer available.' });
    if (String(story.owner) === String(req.user._id)) return res.status(400).json({ message: 'You cannot report your own Story.' });
    await Story.updateOne(
      { _id: story._id, 'reports.user': { $ne: req.user._id } },
      { $push: { reports: { user: req.user._id, reason } }, $inc: { openReports: 1 } },
    );
    res.json({ message: 'Report submitted for review.' });
  } catch (error) { res.status(500).json({ message: 'Could not report Story.' }); }
});

// Owner only: who viewed / liked this Story, and whether I already follow them.
router.get('/:id/viewers', protect, async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid Story.' });
    const story = await Story.findOne({ _id: req.params.id, owner: req.user._id }).select('viewedBy likedBy').lean();
    if (!story) return res.status(404).json({ message: 'Story not found.' });
    const blocked = new Set((await blockedIds(req.user._id)).map(String));
    const viewerIds = (story.viewedBy || []).filter((id) => !blocked.has(String(id)));
    const likedSet = new Set((story.likedBy || []).map(String));
    const followingSet = new Set((await followingIds(req.user._id)).map(String));
    const users = await User.find({ _id: { $in: viewerIds } }).select('_id name avatar profileId').lean();
    const byId = new Map(users.map((u) => [String(u._id), u]));
    // Newest viewer first; people who liked come before people who only viewed.
    const items = [...viewerIds].reverse().map((id) => byId.get(String(id))).filter(Boolean).map((u) => ({
      _id: u._id, name: u.name, avatar: u.avatar, profileId: u.profileId,
      liked: likedSet.has(String(u._id)),
      following: followingSet.has(String(u._id)),
    })).sort((a, b) => Number(b.liked) - Number(a.liked));
    res.json({ viewCount: items.length, likeCount: items.filter((x) => x.liked).length, items });
  } catch (error) { res.status(500).json({ message: 'Could not load viewers.' }); }
});

router.delete('/:id', protect, async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid Story.' });
    const story = await Story.findOne({ _id: req.params.id, owner: req.user._id });
    if (!story) return res.status(404).json({ message: 'Story not found.' });
    const removed = await removeStorySafely(story);
    if (!removed) return res.status(503).json({ message: 'Story removal is queued for retry.' });
    res.json({ success: true });
  } catch (error) { res.status(500).json({ message: 'Could not delete Story.' }); }
});

storyCronRouter.get('/stories-cleanup', cronOrAdmin, async (_req, res) => {
  try {
    await flushGameDeletions().catch((e) => console.error('Game sync failed:', e.message));
    const due = await Story.find({ $or: [{ expiresAt: { $lte: new Date() } }, { cleanupPending: true }] }).sort({ expiresAt: 1 }).limit(100);
    let deleted = 0;
    let pending = 0;
    for (const story of due) {
      if (await removeStorySafely(story)) deleted += 1;
      else pending += 1;
    }
    res.json({ ok: true, processed: due.length, deleted, pending });
  } catch (error) { res.status(500).json({ message: 'Story cleanup failed.' }); }
});

export default router;
