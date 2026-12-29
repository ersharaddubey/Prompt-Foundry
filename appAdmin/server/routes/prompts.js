import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import ImageKit from 'imagekit';
import Prompt from '../models/Prompt.js';
import GeneratedImage from '../models/GeneratedImage.js';
import { escapeRegex } from '../lib/regex.js';
import { shuffleIds } from '../lib/shuffle.js';
import { protect } from '../middleware/auth.js';
import { adminGuard } from '../middleware/adminOnly.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { categorizeBatch, aiEnabled } from '../lib/whatsapp-import/moderate.js';
import { cached } from '../lib/cache.js';
import { wantsFresh } from '../lib/fresh.js';

const router = express.Router();
const aiLimit = rateLimit({ name: 'admin-ai', max: 600, windowMs: 60 * 60 * 1000 });

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files allowed'), false);
  },
});

let imagekit = null;
function getImageKit() {
  if (imagekit) return imagekit;
  const publicKey = process.env.IMAGEKIT_PUBLIC_KEY;
  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  const urlEndpoint = process.env.IMAGEKIT_URL_ENDPOINT;
  if (!publicKey || !privateKey || !urlEndpoint) {
    return null;
  }
  imagekit = new ImageKit({ publicKey, privateKey, urlEndpoint });
  return imagekit;
}

async function uploadToImageKit(buffer, fileName) {
  const ik = getImageKit();
  if (!ik) {
    throw new Error(
      'ImageKit not configured. Set IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, IMAGEKIT_URL_ENDPOINT in .env'
    );
  }
  const result = await ik.upload({
    file: buffer.toString('base64'),
    fileName: fileName || `prompt-${Date.now()}.jpg`,
    folder: '/somyalaya-prompts',
  });
  return result.url;
}

// Admin category counts. Normalize legacy blank, missing and whitespace-only values.
router.get('/category-counts', async (req, res) => {
  try {
    const [groups, total] = await Promise.all([
      Prompt.aggregate([
        { $set: { normalizedCategory: { $trim: { input: { $ifNull: ['$category', ''] } } } } },
        { $group: { _id: '$normalizedCategory', count: { $sum: 1 } } },
      ]),
      Prompt.countDocuments({}),
    ]);
    const counts = {};
    let uncategorized = 0;
    for (const item of groups) {
      const name = String(item._id || '').trim();
      if (!name || name.toLowerCase() === 'uncategorized') {
        uncategorized += item.count;
      } else {
        counts[name] = (counts[name] || 0) + item.count;
      }
    }
    res.json({ counts, uncategorized, total });
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

// Get all prompts
const CACHE_MS = 30 * 1000;
const categoryKey = (v) => String(v ?? '').trim().toLowerCase();
const loadCatalog = async () => (await Prompt.find({})).map((p) => p.toJSON());
const time = (p) => new Date(p.createdAt || 0).getTime();
const SORTS = {
  latest: (a, b) => time(b) - time(a),
  popular: (a, b) => (b.uses || 0) - (a.uses || 0) || (b.likes || 0) - (a.likes || 0) || time(b) - time(a),
  featured: (a, b) => Number(b.isFeatured) - Number(a.isFeatured) || time(b) - time(a),
};

router.get('/', async (req, res) => {
  try {
    const { category, search, page = 1, limit = 24, sort = 'latest', seed = '' } = req.query;
    const size = Math.min(Math.max(parseInt(limit) || 24, 1), 100);
    const current = Math.max(parseInt(page) || 1, 1);
    const skip = (current - 1) * size;

    // Poori list ek hi baar DB se; filter, sort aur page memory me.
    let list = wantsFresh(req) ? await loadCatalog() : await cached('prompts', CACHE_MS, loadCatalog);

    if (category === '__uncategorized__') {
      list = list.filter((p) => ['', 'uncategorized'].includes(categoryKey(p.category)));
    } else if (category && category !== 'All' && category !== 'All Prompts') {
      list = list.filter((p) => categoryKey(p.category) === categoryKey(category));
    }

    if (search) {
      const term = new RegExp(escapeRegex(search), 'i');
      list = list.filter((p) => term.test(p.title || '') || term.test(p.promptText || '') || (p.tags || []).some((t) => term.test(t)));
    }

    let prompts;
    if (sort === 'random') {
      const byId = new Map(list.map((p) => [String(p._id), p]));
      prompts = shuffleIds([...byId.keys()], String(seed).slice(0, 32)).slice(skip, skip + size).map((id) => byId.get(id));
    } else {
      prompts = [...list].sort(SORTS[sort] || SORTS.latest).slice(skip, skip + size);
    }
    const total = list.length;

    // Vercel CDN: 60s fresh, fir purana turant dekar background me update.
    res.set('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=600');
    res.json({
      prompts,
      total,
      page: current,
      pages: Math.ceil(total / size),
    });
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Get single
router.get('/:id', async (req, res) => {
  try {
    const prompt = await Prompt.findById(req.params.id);
    if (!prompt) return res.status(404).json({ message: 'Prompt not found' });
    res.json(prompt);
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Create with image upload (admin)
router.post('/', adminGuard, upload.single('image'), async (req, res) => {
  try {
    const { title, promptText, category, tags, authorName, authorUsername } = req.body;

    if (!title || !promptText) {
      return res.status(400).json({ message: 'Title and prompt text are required' });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'Image file is required (upload, not URL)' });
    }

    const imageUrl = await uploadToImageKit(req.file.buffer, req.file.originalname);

    const prompt = await Prompt.create({
      title: title.trim(),
      promptText: promptText.trim(),
      imageUrl,
      category: category || 'Uncategorized',
      tags: tags
        ? (typeof tags === 'string' ? tags.split(',').map((t) => t.trim()).filter(Boolean) : tags)
        : [],
      author: {
        name: authorName || 'Admin',
        username: authorUsername || '@admin',
      },
    });

    res.status(201).json(prompt);
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Update (admin) — can also upload new image
router.put('/:id', adminGuard, upload.single('image'), async (req, res) => {
  try {
    const updates = {};
    const fields = ['title', 'promptText', 'category', 'isFeatured', 'aspectRatio'];
    for (const key of fields) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (req.body.tags !== undefined) {
      updates.tags =
        typeof req.body.tags === 'string'
          ? req.body.tags.split(',').map((t) => t.trim()).filter(Boolean)
          : req.body.tags;
    }
    if (req.body.authorName || req.body.authorUsername) {
      updates.author = {
        name: req.body.authorName || 'Admin',
        username: req.body.authorUsername || '@admin',
      };
    }
    if (req.file) {
      updates.imageUrl = await uploadToImageKit(req.file.buffer, req.file.originalname);
    }

    const prompt = await Prompt.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!prompt) return res.status(404).json({ message: 'Prompt not found' });
    res.json(prompt);
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Delete
router.delete('/:id', adminGuard, async (req, res) => {
  try {
    const prompt = await Prompt.findByIdAndDelete(req.params.id);
    if (!prompt) return res.status(404).json({ message: 'Prompt not found' });
    res.json({ message: 'Prompt deleted', id: req.params.id });
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// AI category: ek call = chhota batch, UI loop me bulata hai.
router.post('/ai-categorize', aiLimit, adminGuard, async (req, res) => {
  try {
    if (!aiEnabled()) return res.status(400).json({ message: 'ANTHROPIC_API_KEY set nahi hai' });
    // Pehli call: jo pichli baar Uncategorized reh gaye unhe dobara try karo.
    if (req.body?.retry) await Prompt.updateMany({ category: { $in: [null, '', 'Uncategorized'] } }, { $set: { aiCategorizedAt: null } });
    res.json(await categorizeBatch());
  } catch (error) {
    console.error('AI categorize', error);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Bulk category assignment for selected gallery prompts.
router.post('/bulk-category', adminGuard, async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? [...new Set(req.body.ids)].slice(0, 500) : [];
    const category = String(req.body?.category || '').trim();
    if (!ids.length || !category) return res.status(400).json({ message: 'Select prompts and a category' });
    if (!ids.every((id) => mongoose.isValidObjectId(id))) return res.status(400).json({ message: 'Invalid prompt id' });
    const result = await Prompt.updateMany({ _id: { $in: ids } }, { $set: { category } });
    res.json({ ok: true, modified: result.modifiedCount ?? result.nModified ?? 0 });
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

// Bulk permanent deletion for selected gallery prompts.
router.post('/bulk-delete', adminGuard, async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? [...new Set(req.body.ids)].slice(0, 500) : [];
    if (!ids.length) return res.status(400).json({ message: 'Select at least one prompt' });
    if (!ids.every((id) => mongoose.isValidObjectId(id))) return res.status(400).json({ message: 'Invalid prompt id' });
    const result = await Prompt.deleteMany({ _id: { $in: ids } });
    res.json({ ok: true, deleted: result.deletedCount || 0 });
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});


// Community face: only if this user owns a gallery image that was generated FROM this prompt.
router.post('/:id/community-face', protect, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid prompt id' });
    const imageUrl = String(req.body?.imageUrl || '').trim();
    if (!imageUrl.startsWith('https://') && !imageUrl.startsWith('http://')) {
      return res.status(400).json({ message: 'A valid image URL is required.' });
    }
    // Must be this user's gallery image AND linked to THIS catalog prompt.
    const owned = await GeneratedImage.findOne({
      user: req.user._id,
      imageUrl,
      sourcePromptId: req.params.id,
    }).select('_id imageUrl sourcePromptId expiresAt').lean();
    if (!owned) {
      return res.status(400).json({
        message: 'Image must be in your gallery and must have been created from this same prompt.',
      });
    }
    const prompt = await Prompt.findByIdAndUpdate(
      req.params.id,
      { $set: { imageUrl } },
      { new: true }
    );
    if (!prompt) return res.status(404).json({ message: 'Prompt not found' });
    // Personal gallery copy expires in 24h; the prompt keeps the public face permanently.
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await GeneratedImage.updateOne({ _id: owned._id }, { $set: { expiresAt } });
    res.json({
      ok: true,
      prompt: { _id: prompt._id, imageUrl: prompt.imageUrl, title: prompt.title },
      galleryExpiresAt: expiresAt,
    });
  } catch (error) {
    res.status(500).json({ message: 'Could not update prompt image.' });
  }
});

// Increment uses
router.post('/:id/use', async (req, res) => {
  try {
    const prompt = await Prompt.findByIdAndUpdate(
      req.params.id,
      { $inc: { uses: 1 } },
      { new: true }
    );
    res.json(prompt);
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// One like per user.
router.post('/:id/like', protect, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid prompt id' });
    const liked = await Prompt.findOneAndUpdate(
      { _id: req.params.id, likedBy: { $ne: req.user._id } },
      { $addToSet: { likedBy: req.user._id }, $inc: { likes: 1 } },
      { new: true, projection: { likedBy: 0 } }
    );
    res.json(liked || (await Prompt.findById(req.params.id)));
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

export default router;