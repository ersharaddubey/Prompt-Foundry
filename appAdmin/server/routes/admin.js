import AiReport from '../models/AiReport.js';
import express from 'express';
import expressRateLimit from 'express-rate-limit';
import { gameRequest } from '../lib/gameSync.js';
import User from '../models/User.js';
import Story from '../models/Story.js';
import Banner from '../models/Banner.js';
import GeneratedImage from '../models/GeneratedImage.js';
import CommunityPost from '../models/CommunityPost.js';
import Category from '../models/Category.js';
import Setting from '../models/Setting.js';
import AdConfig from '../models/AdConfig.js';
import { AD_PROVIDERS, ADMOB_UNIT_ID, INTERSTITIAL_PLACES, NATIVE_PLACES, cleanPlacements, pickPlaces } from '../lib/adPlacements.js';
import { adminGuard, isAdminUser } from '../middleware/adminOnly.js';
import { deleteAccountData } from '../lib/deleteAccount.js';
import { removeFile } from '../lib/media.js';
import { escapeRegex } from '../lib/regex.js';

import { rewardSettings } from '../lib/rewardSettings.js';

const router = express.Router();
router.use(adminGuard);
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => { console.error('Admin route failed:', e); res.status(500).json({ message: 'Something went wrong' }); });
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
router.get('/story-reports', wrap(async (_req, res) => res.json(
  await Story.find({ openReports: { $gt: 0 }, expiresAt: { $gt: new Date() } }).populate('owner', 'name profileId').sort({ openReports: -1, createdAt: -1 }).limit(200).lean())));
// Keeps who reported, so the Story stays hidden for them.
router.post('/stories/:id/dismiss-reports', wrap(async (req, res) => {
  if (found(res, await Story.findByIdAndUpdate(req.params.id, { openReports: 0 }))) res.json({ success: true });
}));
router.get('/game-reports', wrap(async (_req, res) => res.json(await gameRequest('/auth/internal/reports'))));
router.post('/game-reports/:id', wrap(async (req, res) => res.json(await gameRequest(
  '/auth/internal/reports/' + encodeURIComponent(req.params.id), { method: 'POST', body: JSON.stringify({ action: req.body.action }) }))));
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


router.get('/ai-reports', async (_req, res) => {
  try {
    res.json({ items: await AiReport.find().sort({ createdAt: -1 }).limit(200).populate('user', 'name email').lean() });
  } catch (error) {
    res.status(500).json({ message: 'Could not load reports.' });
  }
});

router.put('/ad-config', expressRateLimit({ windowMs: 15 * 60 * 1000, limit: 100 }), wrap(async (req, res) => {
  const body = req.body || {};
  const provider = AD_PROVIDERS.includes(body.provider) ? body.provider : 'crossindie';
  const rewardProvider = AD_PROVIDERS.includes(body.rewardProvider) ? body.rewardProvider : 'admob';
  const placements = cleanPlacements(body.placements);
  const adtogetherAppId = String(body.adtogetherAppId || '').trim().slice(0, 200);
  const admobBannerId = String(body.admobBannerId || '').trim();
  const admobGameBannerId = String(body.admobGameBannerId || '').trim();
  const used = [provider, ...Object.values(placements)];
  if (used.includes('adtogether') && !adtogetherAppId) return res.status(400).json({ message: 'AdTogether App ID is required' });
  if ([admobBannerId, admobGameBannerId].some((id) => id && !ADMOB_UNIT_ID.test(id))) {
    return res.status(400).json({ message: 'AdMob banner ID ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX is the expected format (not the App ID with ~)' });
  }
  // A missing field keeps the saved value.
  const saved = await AdConfig.findOne({ key: 'banner' }).lean();
  const update = { ...rewardSettings({ ...saved, ...body }), provider, rewardProvider, placements, adtogetherAppId, admobBannerId, admobGameBannerId,
    appOpen: body.appOpen === true,
    rewardedInterstitial: body.rewardedInterstitial === true,
    rewardSsv: body.rewardSsv === true,
    interstitialPlaces: pickPlaces(INTERSTITIAL_PLACES, body.interstitialPlaces),
    nativePlaces: pickPlaces(NATIVE_PLACES, body.nativePlaces),
  };
  await AdConfig.updateOne({ key: 'banner' }, update, { upsert: true });
  res.json(update);
}));

export default router;
