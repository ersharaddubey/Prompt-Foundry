import express from 'express';
import multer from 'multer';
import ImageKit from 'imagekit';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import TravelMemory from '../models/TravelMemory.js';
import { protect } from '../middleware/auth.js';
import { escapeRegex } from '../lib/regex.js';
import { removeFile } from '../lib/media.js';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => file.mimetype?.startsWith('image/')
    ? cb(null, true) : cb(new Error('Only image files are allowed')),
});
let imagekit;
function getImageKit() {
  if (!imagekit) {
    const { IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, IMAGEKIT_URL_ENDPOINT } = process.env;
    if (!IMAGEKIT_PUBLIC_KEY || !IMAGEKIT_PRIVATE_KEY || !IMAGEKIT_URL_ENDPOINT) return null;
    imagekit = new ImageKit({ publicKey: IMAGEKIT_PUBLIC_KEY, privateKey: IMAGEKIT_PRIVATE_KEY, urlEndpoint: IMAGEKIT_URL_ENDPOINT });
  }
  return imagekit;
}
async function storeImage(file) {
  const ik = getImageKit();
  if (!ik) throw new Error('ImageKit is not configured on the server.');
  const result = await ik.upload({
    file: file.buffer.toString('base64'),
    fileName: file.originalname || `travel-${Date.now()}.jpg`,
    folder: '/prompt-foundry-travel',
  });
  return { imageUrl: result.url, imageFileId: result.fileId || '' };
}
const tagsFrom = (value) => Array.isArray(value) ? value : String(value || '').split(',').map(x => x.trim()).filter(Boolean);
const adminOnly = (req, res) => {
  const role = String(req.user?.role || req.user?.accountType || '').toLowerCase();
  const allowedEmails = String(process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL || '')
    .split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);
  const emailAllowed = req.user?.email && allowedEmails.includes(String(req.user.email).toLowerCase());
  if (!req.user || !(req.user.isAdmin === true || ['admin', 'superadmin'].includes(role) || emailAllowed)) {
    res.status(403).json({ message: 'Admin access required. Configure ADMIN_EMAILS on the API server.' });
    return false;
  }
  return true;
};

// Category values used by the mobile upload form.
router.get('/categories', (_req, res) => res.json([
  'Nature', 'Mountains', 'Beach', 'City', 'Culture', 'Adventure', 'Food', 'Wildlife', 'Other',
]));

// Cities that have at least one approved public travel memory.
router.get('/cities', async (_req, res) => {
  try {
    const rows = await TravelMemory.aggregate([
      { $match: { status: 'approved', visibility: 'public', city: { $exists: true, $ne: '' } } },
      {
        $group: {
          _id: { city: '$city', country: '$country' },
          count: { $sum: 1 },
          coverImage: { $first: '$imageUrl' },
        },
      },
      { $sort: { count: -1, '_id.city': 1 } },
      {
        $project: {
          _id: 0,
          city: '$_id.city',
          country: '$_id.country',
          count: 1,
          coverImage: 1,
        },
      },
    ]);
    res.json({ cities: rows });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Public feed: only approved public memories are visible.
router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));
    const query = { status: 'approved', visibility: 'public' };
    if (req.query.category) query.category = String(req.query.category);
    if (req.query.city) query.city = { $regex: `^${escapeRegex(String(req.query.city).trim())}$`, $options: 'i' };
    if (req.query.q) {
      const term = escapeRegex(String(req.query.q).trim());
      query.$or = ['title', 'description', 'locationName', 'city', 'country', 'tags'].map(k => ({ [k]: { $regex: term, $options: 'i' } }));
    }
    const sort = req.query.sort === 'popular' || req.query.sort === 'trending'
      ? { likeCount: -1, createdAt: -1 } : { createdAt: -1 };
    const [items, total] = await Promise.all([
      TravelMemory.find(query).populate('creator', 'name username avatar').sort(sort).skip((page - 1) * limit).limit(limit).lean(),
      TravelMemory.countDocuments(query),
    ]);
    res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.get('/admin/all', protect, async (req, res) => {
  if (!adminOnly(req, res)) return;
  try {
    const status = String(req.query.status || 'all');
    const query = status === 'all' ? {} : { status };
    if (req.query.search) query.$or = ['title', 'locationName', 'city', 'country', 'category'].map(k => ({ [k]: { $regex: escapeRegex(req.query.search), $options: 'i' } }));
    const items = await TravelMemory.find(query).populate('creator', 'name username email avatar').sort({ createdAt: -1 }).limit(500).lean();
    res.json({ items, total: await TravelMemory.countDocuments(query) });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.post('/', protect, upload.single('image'), async (req, res) => {
  try {
    const { title, description, locationName, city, country, category, visibility, ownershipConfirmed, externalLink } = req.body;
    if (!req.file) return res.status(400).json({ message: 'Photo is required.' });
    if (!title?.trim() || !locationName?.trim() || !country?.trim() || !category?.trim()) {
      return res.status(400).json({ message: 'Title, location, country and category are required.' });
    }
    if (String(ownershipConfirmed) !== 'true') return res.status(400).json({ message: 'Photo ownership confirmation is required.' });
    const image = await storeImage(req.file);
    const memory = await TravelMemory.create({
      title: title.trim(), description: String(description || '').trim(), locationName: locationName.trim(),
      city: String(city || '').trim(), country: country.trim(), category: category.trim(),
      tags: tagsFrom(req.body.tags), visibility: visibility === 'private' ? 'private' : 'public',
      ownershipConfirmed: true, creator: req.user._id, ...image, status: 'pending',
      externalLink: String(externalLink || '').trim(),
    });
    res.status(201).json({ message: 'Travel memory uploaded and is pending admin review.', item: memory });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

// Admin: direct upload (auto-approved) with optional external link — for blank/city pages.
router.post('/admin/create', protect, upload.single('image'), async (req, res) => {
  if (!adminOnly(req, res)) return;
  try {
    const { title, description, locationName, city, country, category, externalLink } = req.body;
    if (!req.file) return res.status(400).json({ message: 'Image is required.' });
    if (!title?.trim() || !locationName?.trim() || !city?.trim() || !country?.trim()) {
      return res.status(400).json({ message: 'Title, location, city and country are required.' });
    }
    const image = await storeImage(req.file);
    const memory = await TravelMemory.create({
      title: title.trim(),
      description: String(description || '').trim(),
      locationName: locationName.trim(),
      city: city.trim(),
      country: country.trim(),
      category: String(category || 'City').trim(),
      tags: tagsFrom(req.body.tags),
      visibility: 'public',
      ownershipConfirmed: true,
      creator: req.user._id,
      ...image,
      status: 'approved',
      externalLink: String(externalLink || '').trim(),
    });
    res.status(201).json({ message: 'Travel location image published.', item: memory });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get('/admin/pending', protect, async (req, res) => {
  if (!adminOnly(req, res)) return;
  try {
    const items = await TravelMemory.find({ status: 'pending' }).populate('creator', 'name username email avatar').sort({ createdAt: -1 }).lean();
    res.json({ items, total: items.length });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.patch('/admin/:id/moderate', protect, async (req, res) => {
  if (!adminOnly(req, res)) return;
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid travel memory ID.' });
  const action = String(req.body.action || '');
  const statusMap = { approve: 'approved', reject: 'rejected', remove: 'removed' };
  if (!statusMap[action]) return res.status(400).json({ message: 'Action must be approve, reject or remove.' });
  try {
    const item = await TravelMemory.findByIdAndUpdate(req.params.id, {
      status: statusMap[action], moderationNote: String(req.body.note || '').slice(0, 500),
    }, { new: true, runValidators: true }).populate('creator', 'name username email avatar');
    if (!item) return res.status(404).json({ message: 'Travel memory not found.' });
    res.json({ message: `Travel memory ${statusMap[action]}.`, item });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.delete('/admin/:id', protect, async (req, res) => {
  if (!adminOnly(req, res)) return;
  try {
    const item = await TravelMemory.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: 'Travel memory not found.' });
    await removeFile(item.imageFileId);
    res.json({ message: 'Travel memory deleted.' });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

// Public detail; a signed-in viewer also gets likedByMe / savedByMe.
const optionalUserId = (req) => {
  try { return jwt.verify(req.headers.authorization.split(' ')[1], process.env.JWT_SECRET).id; }
  catch (_) { return null; }
};
const publicMemory = (id) => ({ _id: id, status: 'approved', visibility: 'public' });
const checkId = (req, res, next) => mongoose.isValidObjectId(req.params.id)
  ? next() : res.status(400).json({ message: 'Invalid travel memory ID.' });
const notFound = (res) => res.status(404).json({ message: 'Travel memory not found.' });

router.get('/:id', checkId, async (req, res) => {
  try {
    const item = await TravelMemory.findOne(publicMemory(req.params.id)).select('+likedBy +savedBy').populate('creator', 'name username avatar').lean();
    if (!item) return notFound(res);
    const me = optionalUserId(req);
    const has = (list) => !!me && (list || []).some((x) => String(x) === String(me));
    const { likedBy, savedBy, ...rest } = item;
    res.json({ ...rest, likedByMe: has(likedBy), savedByMe: has(savedBy) });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.post('/:id/like', protect, checkId, async (req, res) => {
  try {
    const me = req.user._id;
    let item = await TravelMemory.findOneAndUpdate(
      { ...publicMemory(req.params.id), likedBy: { $ne: me } },
      { $addToSet: { likedBy: me }, $inc: { likeCount: 1 } }, { new: true });
    const liked = !!item;
    if (!item) {
      item = await TravelMemory.findOneAndUpdate(
        { ...publicMemory(req.params.id), likedBy: me },
        { $pull: { likedBy: me }, $inc: { likeCount: -1 } }, { new: true });
    }
    if (!item) return notFound(res);
    res.json({ liked, likeCount: item.likeCount });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.post('/:id/save', protect, checkId, async (req, res) => {
  try {
    const me = req.user._id;
    const added = await TravelMemory.findOneAndUpdate(
      { ...publicMemory(req.params.id), savedBy: { $ne: me } }, { $addToSet: { savedBy: me } });
    if (!added) {
      const removed = await TravelMemory.findOneAndUpdate(publicMemory(req.params.id), { $pull: { savedBy: me } });
      if (!removed) return notFound(res);
    }
    res.json({ saved: !!added });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.post('/:id/report', protect, checkId, async (req, res) => {
  try {
    const reason = String(req.body?.reason || '');
    if (!['copyright', 'inappropriate', 'spam'].includes(reason)) return res.status(400).json({ message: 'Invalid report reason.' });
    if (!await TravelMemory.exists(publicMemory(req.params.id))) return notFound(res);
    // One report per user per photo.
    await TravelMemory.updateOne(
      { _id: req.params.id, 'reports.user': { $ne: req.user._id } },
      { $push: { reports: { user: req.user._id, reason } } });
    res.json({ message: 'Report submitted for review.' });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.post('/:id/inspire', protect, checkId, async (req, res) => {
  try {
    const item = await TravelMemory.findOneAndUpdate(publicMemory(req.params.id), { $inc: { aiCreationCount: 1 } }, { new: true });
    if (!item) return notFound(res);
    res.json({ aiCreationCount: item.aiCreationCount });
  } catch (error) { res.status(500).json({ message: error.message }); }
});

export default router;
