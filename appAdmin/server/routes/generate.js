import express from 'express';
import multer from 'multer';
import ImageKit from 'imagekit';
import crypto from 'crypto';
import sharp from 'sharp';
import GeneratedImage from '../models/GeneratedImage.js';
import AiReport from '../models/AiReport.js';
import Prompt from '../models/Prompt.js';
import CommunityPost from '../models/CommunityPost.js';
import { removeFile } from '../lib/media.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// Flag an AI-generated image. Admins read these at /api/admin/ai-reports.
router.post('/report', protect, async (req, res) => {
  try {
    const { imageUrl, reason } = req.body || {};
    await AiReport.create({ user: req.user._id, imageUrl: String(imageUrl || ''), reason });
    res.status(201).json({ message: 'Report submitted for review.' });
  } catch (error) {
    res.status(400).json({ message: 'Could not submit the report.' });
  }
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => file.mimetype?.startsWith('image/') ? cb(null, true) : cb(new Error('Only image files are allowed')),
});
const imagekit = new ImageKit({
  publicKey: process.env.IMAGEKIT_PUBLIC_KEY || '',
  privateKey: process.env.IMAGEKIT_PRIVATE_KEY || '',
  urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT || '',
});

async function uploadToImageKit(buffer, folder = '/prompt-foundry/generated') {
  if (!process.env.IMAGEKIT_PUBLIC_KEY || !process.env.IMAGEKIT_PRIVATE_KEY || !process.env.IMAGEKIT_URL_ENDPOINT) {
    throw new Error('ImageKit is not configured on the server.');
  }
  const uploaded = await imagekit.upload({
    file: buffer.toString('base64'),
    fileName: `pf-${Date.now()}-${crypto.randomBytes(5).toString('hex')}.webp`,
    folder,
    useUniqueFileName: true,
    tags: ['prompt-foundry'],
  });
  if (!uploaded?.url) throw new Error('ImageKit did not return an image URL');
  return uploaded;
}

// Edit an uploaded image with safe, server-side Sharp transformations.
router.post('/edit-image', protect, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Choose an image to edit.' });
    const operation = String(req.body?.operation || 'enhance');
    const allowed = ['enhance', 'square', 'portrait', 'landscape'];
    if (!allowed.includes(operation)) return res.status(400).json({ message: 'Unsupported edit operation.' });

    let pipeline = sharp(req.file.buffer, { limitInputPixels: 40_000_000 }).rotate();
    let ratio = '3:4';
    if (operation === 'enhance') {
      pipeline = pipeline.normalize().modulate({ brightness: 1.03, saturation: 1.08 }).sharpen({ sigma: 0.8 });
    } else if (operation === 'square') {
      pipeline = pipeline.resize(1024, 1024, { fit: 'cover', position: 'attention' });
      ratio = '1:1';
    } else if (operation === 'portrait') {
      pipeline = pipeline.resize(768, 1024, { fit: 'cover', position: 'attention' });
      ratio = '3:4';
    } else if (operation === 'landscape') {
      pipeline = pipeline.resize(1024, 768, { fit: 'cover', position: 'attention' });
      ratio = '4:3';
    }

    const output = await pipeline.webp({ quality: 88, effort: 4 }).toBuffer();
    if (!output.length || output.length > 20 * 1024 * 1024) return res.status(422).json({ message: 'Edited image is too large to save.' });
    const uploaded = await uploadToImageKit(output, '/prompt-foundry/edited');
    const promptText = `Image editor · ${operation}`;
    const promptHash = crypto.createHash('sha256').update(`${req.user._id}|${Date.now()}|${crypto.randomBytes(8).toString('hex')}`).digest('hex');
    const saved = await GeneratedImage.create({
      promptHash,
      promptText,
      imageUrl: uploaded.url,
      model: 'prompt-foundry-image-editor',
      ratio,
      storageProvider: 'imagekit',
      storagePath: uploaded.filePath || '',
      user: req.user._id,
      isCached: false,
    });
    res.status(201).json({ success: true, imageUrl: uploaded.url, imageId: saved._id, operation, ratio });
  } catch (error) {
    res.status(422).json({ message: error.message || 'Could not edit this image.' });
  }
});

// Save an externally generated image URL into the user gallery (optional sourcePromptId for face rotation).
router.post('/save-from-url', protect, async (req, res) => {
  try {
    const imageUrl = String(req.body?.imageUrl || '').trim();
    const promptText = String(req.body?.promptText || '').trim().slice(0, 4000);
    const ratio = String(req.body?.ratio || '3:4').slice(0, 10);
    const sourcePromptId = req.body?.sourcePromptId ? String(req.body.sourcePromptId) : null;
    if (!imageUrl.startsWith('https://')) return res.status(400).json({ message: 'A valid https image URL is required.' });
    if (!promptText) return res.status(400).json({ message: 'Prompt text is required.' });
    let promptRef = null;
    if (sourcePromptId) {
      if (!/^[a-f\d]{24}$/i.test(sourcePromptId)) return res.status(400).json({ message: 'Invalid source prompt id.' });
      promptRef = sourcePromptId;
    } else {
      // If user pasted a catalog prompt from outside, link by exact prompt text match.
      const match = await Prompt.findOne({ promptText: promptText }).select('_id').lean();
      if (match?._id) promptRef = match._id;
    }
    const promptHash = crypto.createHash('sha256').update(`${req.user._id}|${imageUrl}|${Date.now()}`).digest('hex');
    // Keep our own copy: external links expire or need a login. ImageKit fetches the URL itself.
    let copy = null;
    try {
      const uploaded = await imagekit.upload({
        file: imageUrl,
        fileName: `pf-${Date.now()}-${crypto.randomBytes(5).toString('hex')}.jpg`,
        folder: '/prompt-foundry/imported',
        useUniqueFileName: true,
        tags: ['prompt-foundry', 'imported'],
      });
      if (uploaded?.fileType === 'image') copy = uploaded;
      else if (uploaded?.fileId) await removeFile(uploaded.fileId);
    } catch (error) {
      console.error('Import copy failed, keeping external link:', error?.message || error);
    }

    const saved = await GeneratedImage.create({
      promptHash,
      promptText,
      imageUrl: copy?.url || imageUrl,
      model: String(req.body?.provider || 'external').slice(0, 40),
      ratio,
      user: req.user._id,
      isCached: false,
      sourcePromptId: promptRef,
      storageProvider: copy ? 'imagekit' : 'external',
      storagePath: copy?.filePath || '',
    });
    res.status(201).json({ success: true, imageId: saved._id, imageUrl: saved.imageUrl, sourcePromptId: saved.sourcePromptId });
  } catch (error) {
    res.status(422).json({ message: error.message || 'Could not save image to gallery.' });
  }
});

// ---------- Gallery: user's generated images ----------
router.get('/gallery', protect, async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 60);
    const filter = {
      user: req.user._id,
      isCached: false,
      $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }],
    };
    const [items, total] = await Promise.all([
      GeneratedImage.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
        .select('imageUrl promptText ratio createdAt storagePath sourcePromptId').lean(),
      GeneratedImage.countDocuments(filter),
    ]);
    res.json({ items, total, page, hasMore: page * limit < total });
  } catch (error) { res.status(500).json({ message: 'Could not load gallery' }); }
});

router.delete('/gallery/:id', protect, async (req, res) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ message: 'Invalid image id' });
    const removed = await GeneratedImage.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!removed) return res.status(404).json({ message: 'Image not found' });
    // Community posts show the same file, so keep it while one exists.
    if (!(await CommunityPost.exists({ imageUrl: removed.imageUrl }))) await removeFile(null, removed.storagePath);
    res.json({ success: true, id: removed._id });
  } catch (error) { res.status(500).json({ message: 'Could not delete image' }); }
});

// Drop expired personal gallery copies (public prompt face stays on Prompt).
router.post('/gallery-cleanup', protect, async (req, res) => {
  try {
    const due = await GeneratedImage.find({
      user: req.user._id,
      expiresAt: { $lte: new Date() },
      isCached: false,
    }).limit(50);
    let removed = 0;
    for (const item of due) {
      await GeneratedImage.deleteOne({ _id: item._id });
      removed += 1;
    }
    res.json({ ok: true, removed });
  } catch (error) {
    res.status(500).json({ message: 'Cleanup failed' });
  }
});

export default router;

