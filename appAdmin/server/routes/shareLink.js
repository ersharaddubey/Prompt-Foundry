import express from 'express';
import ShortLink from '../models/ShortLink.js';
import { protect } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { CODE_RE, SHORT_LINK_TTL_MS, hashUrl, makeCode, normalizeShareUrl } from '../lib/shortLink.js';

const router = express.Router();

const publicBase = (req) => String(process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');

// POST /api/s { url } -> { link: "https://host/s/Ab3dE9x" }
router.post(
  '/',
  protect,
  rateLimit({ name: 'short-create', max: 60, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }),
  async (req, res) => {
    try {
      const url = normalizeShareUrl(req.body?.url);
      if (!url) return res.status(400).json({ message: 'This link cannot be shortened.' });

      const urlHash = hashUrl(url);
      const expiresAt = new Date(Date.now() + SHORT_LINK_TTL_MS);
      let doc = await ShortLink.findOneAndUpdate({ urlHash }, { $set: { expiresAt } }, { new: true });

      for (let attempt = 0; !doc && attempt < 5; attempt += 1) {
        try {
          doc = await ShortLink.create({ code: makeCode(), urlHash, url, createdBy: req.user._id, expiresAt });
        } catch (e) {
          if (e.code !== 11000) throw e;
          doc = await ShortLink.findOne({ urlHash }); // someone just created the same URL
        }
      }
      if (!doc) return res.status(503).json({ message: 'Could not create a short link. Try again.' });

      res.json({ code: doc.code, link: `${publicBase(req)}/s/${doc.code}` });
    } catch (e) {
      console.error('Short link failed:', e.message);
      res.status(500).json({ message: 'Could not create a short link.' });
    }
  }
);

// GET /s/<code> -> original URL
router.get('/:code', async (req, res) => {
  try {
    if (!CODE_RE.test(req.params.code)) return res.status(404).type('text').send('Link not found.');
    const doc = await ShortLink.findOne({ code: req.params.code }).select('url expiresAt');
    if (!doc || doc.expiresAt <= new Date()) return res.status(404).type('text').send('This link has expired.');
    ShortLink.updateOne({ _id: doc._id }, { $inc: { hits: 1 } }).catch(() => {});
    res.redirect(302, doc.url);
  } catch (e) {
    console.error('Short link redirect failed:', e.message);
    res.status(500).type('text').send('Something went wrong.');
  }
});

export default router;
