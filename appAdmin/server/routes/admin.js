import express from 'express';
import User from '../models/User.js';
import Story from '../models/Story.js';
import Banner from '../models/Banner.js';
import GeneratedImage from '../models/GeneratedImage.js';
import CommunityPost from '../models/CommunityPost.js';
import Category from '../models/Category.js';
import Setting from '../models/Setting.js';
import { adminGuard, isAdminUser } from '../middleware/adminOnly.js';
import { deleteAccountData } from '../lib/deleteAccount.js';
import { removeFile } from '../lib/media.js';
import { escapeRegex } from '../lib/regex.js';

const router = express.Router();
router.use(adminGuard);
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => res.status(500).json({ message: e.message }));
const found = (res, doc) => (doc ? true : (res.status(404).json({ message: 'Not found' }), false));

router.get('/users', wrap(async (req, res) => {
  const q = escapeRegex(String(req.query.q || ''));
  const filter = q ? { $or: ['name', 'email', 'profileId'].map((k) => ({ [k]: { $regex: q, $options: 'i' } })) } : {};
  res.json(await User.find(filter).select('name email profileId isBlocked createdAt').sort({ createdAt: -1 }).limit(100).lean());
}));
// Admins cannot be blocked or deleted from here.
const target = async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!found(res, user)) return null;
  if (isAdminUser(user)) { res.status(400).json({ message: 'Admin accounts are protected.' }); return null; }
  return user;
};
router.patch('/users/:id', wrap(async (req, res) => {
  const user = await target(req, res);
  if (!user) return;
  await User.updateOne({ _id: user._id }, { isBlocked: req.body.isBlocked === true });
  res.json({ success: true });
}));
router.delete('/users/:id', wrap(async (req, res) => {
  const user = await target(req, res);
  if (!user) return;
  await deleteAccountData(user._id);
  res.json({ success: true });
}));

router.get('/stories', wrap(async (_req, res) => res.json(
  await Story.find({ expiresAt: { $gt: new Date() } }).populate('owner', 'name profileId').sort({ createdAt: -1 }).limit(200).lean())));
router.get('/gallery', wrap(async (_req, res) => res.json(
  await GeneratedImage.find().populate('user', 'name profileId').sort({ createdAt: -1 }).limit(200).lean())));
const removeImage = (Model, idField) => wrap(async (req, res) => {
  const doc = await Model.findById(req.params.id);
  if (!found(res, doc)) return;
  // A gallery image shared to Community keeps its file.
  const shared = Model === GeneratedImage && await CommunityPost.exists({ imageUrl: doc.imageUrl });
  if (!shared) await removeFile(doc[idField], doc.storagePath);
  await doc.deleteOne();
  res.json({ success: true });
});
router.delete('/stories/:id', removeImage(Story, 'storageFileId'));
router.delete('/gallery/:id', removeImage(GeneratedImage, 'cloudinaryPublicId'));
router.delete('/community/:id', wrap(async (req, res) => {
  if (found(res, await CommunityPost.findByIdAndDelete(req.params.id))) res.json({ success: true });
}));

// Includes inactive banners (the public route hides them).
router.get('/banners', wrap(async (_req, res) => res.json(await Banner.find().sort({ order: 1, createdAt: -1 }).lean())));

// Includes hidden categories, so they can be shown again.
router.get('/categories', wrap(async (_req, res) => res.json(await Category.find().sort({ order: 1, name: 1 }))));

router.get('/limits', wrap(async (_req, res) => {
  const s = await Setting.findOne({ key: 'generation' }).lean();
  res.json({ hourly: s?.hourly ?? 3, daily: s?.daily ?? 10 });
}));
router.put('/limits', wrap(async (req, res) => {
  const hourly = Number(req.body.hourly), daily = Number(req.body.daily);
  if (![hourly, daily].every((n) => Number.isInteger(n) && n > 0 && n <= 1000)) return res.status(400).json({ message: 'Enter whole numbers from 1 to 1000.' });
  await Setting.updateOne({ key: 'generation' }, { hourly, daily }, { upsert: true });
  res.json({ hourly, daily });
}));

export default router;
