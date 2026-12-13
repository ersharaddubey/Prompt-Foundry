import express from 'express';
import mongoose from 'mongoose';
import ImportedPrompt from '../models/ImportedPrompt.js';
import ImportChannel from '../models/ImportChannel.js';
import { adminGuard, cronOrAdmin } from '../middleware/adminOnly.js';
import { fetchChannelPosts, normalizeChannelUrl } from '../lib/whatsapp-import/apify.js';
import { importPosts, deleteImage } from '../lib/whatsapp-import/store.js';
import { periodSince, runChannelImport, recordChannelError } from '../lib/whatsapp-import/runner.js';

const router = express.Router();
export const cronRouter = express.Router();

const STATUSES = ['pending', 'published', 'rejected'];
const PAGE_SIZE = 24;
const clamp = (v, def, min, max) => Math.min(Math.max(parseInt(v) || def, min), max);
const validId = (id) => mongoose.isValidObjectId(id);
const fail = (res, e, code = 500) => res.status(code).json({ message: String(e?.message || e) });

// ---------- Prompts review ----------
router.get('/prompts', adminGuard, async (req, res) => {
  try {
    const status = req.query.status || 'pending';
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const filter = STATUSES.includes(status) ? { status } : {};

    const [items, total, ...counts] = await Promise.all([
      ImportedPrompt.find(filter).sort({ postedAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
      ImportedPrompt.countDocuments(filter),
      ...STATUSES.map((s) => ImportedPrompt.countDocuments({ status: s })),
    ]);
    res.json({ items, total, pageSize: PAGE_SIZE, counts: Object.fromEntries(STATUSES.map((s, i) => [s, counts[i]])) });
  } catch (e) { fail(res, e); }
});

// Body: { ids: [...], to: "published" }  ya  { all: true, from: "pending", to: "published" }
router.post('/prompts/bulk', adminGuard, async (req, res) => {
  try {
    const b = req.body || {};
    if (!STATUSES.includes(b.to)) return res.status(400).json({ message: 'Galat status' });

    let filter;
    if (Array.isArray(b.ids) && b.ids.length) {
      filter = { _id: { $in: b.ids.slice(0, 500).filter(validId) } };
    } else if (b.all && STATUSES.includes(b.from)) {
      filter = { status: b.from };
    } else {
      return res.status(400).json({ message: 'ids ya (all + from) do' });
    }
    const r = await ImportedPrompt.updateMany(filter, { $set: { status: b.to } });
    res.json({ ok: true, updated: r.modifiedCount });
  } catch (e) { fail(res, e); }
});

router.patch('/prompts/:id', adminGuard, async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
    const b = req.body || {};
    const patch = {};
    if (STATUSES.includes(b.status)) patch.status = b.status;
    if (typeof b.promptText === 'string') patch.promptText = b.promptText.slice(0, 20000);
    if (!Object.keys(patch).length) return res.status(400).json({ message: 'Kuch badla nahi' });

    const item = await ImportedPrompt.findByIdAndUpdate(req.params.id, patch, { new: true }).lean();
    if (!item) return res.status(404).json({ message: 'Prompt nahi mila' });
    res.json({ item });
  } catch (e) { fail(res, e); }
});

router.delete('/prompts/:id', adminGuard, async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
    const row = await ImportedPrompt.findByIdAndDelete(req.params.id).lean();
    if (row?.imageFileId) await deleteImage(row.imageFileId);
    res.json({ ok: true });
  } catch (e) { fail(res, e); }
});

// ---------- Channels ----------
router.get('/channels', adminGuard, async (_req, res) => {
  try {
    res.json({ items: await ImportChannel.find().sort({ createdAt: -1 }).lean() });
  } catch (e) { fail(res, e); }
});

router.post('/channels', adminGuard, async (req, res) => {
  try {
    const b = req.body || {};
    const channelUrl = normalizeChannelUrl(b.channelUrl);
    if (!channelUrl) return res.status(400).json({ message: 'Valid link do: https://whatsapp.com/channel/XXXX' });
    const item = await ImportChannel.create({
      channelUrl,
      label: b.label ? String(b.label).slice(0, 120) : null,
      autoFetch: b.autoFetch !== false,
      autoPublish: !!b.autoPublish,
      maxPosts: clamp(b.maxPosts, 100, 1, 500),
    });
    res.status(201).json({ item });
  } catch (e) {
    if (e?.code === 11000) return fail(res, 'Ye channel pehle se list me hai', 409);
    fail(res, e);
  }
});

router.patch('/channels/:id', adminGuard, async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
    const b = req.body || {};
    const patch = {};
    if (typeof b.autoFetch === 'boolean') patch.autoFetch = b.autoFetch;
    if (typeof b.autoPublish === 'boolean') patch.autoPublish = b.autoPublish;
    if (b.maxPosts != null) patch.maxPosts = clamp(b.maxPosts, 100, 1, 500);
    if (typeof b.label === 'string') patch.label = b.label.slice(0, 120);
    if (!Object.keys(patch).length) return res.status(400).json({ message: 'Kuch badla nahi' });

    const item = await ImportChannel.findByIdAndUpdate(req.params.id, patch, { new: true }).lean();
    if (!item) return res.status(404).json({ message: 'Channel nahi mila' });
    res.json({ item });
  } catch (e) { fail(res, e); }
});

router.delete('/channels/:id', adminGuard, async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
    await ImportChannel.findByIdAndDelete(req.params.id);
    res.json({ ok: true });
  } catch (e) { fail(res, e); }
});

router.post('/channels/:id/fetch', adminGuard, async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
  const ch = await ImportChannel.findById(req.params.id).lean();
  if (!ch) return res.status(404).json({ message: 'Channel nahi mila' });
  try {
    const postedAfter = req.body?.full ? undefined : periodSince(ch.lastFetchedAt);
    const summary = await runChannelImport(ch, { postedAfter });
    res.json({ ok: true, ...summary });
  } catch (e) {
    await recordChannelError(ch, e);
    fail(res, e);
  }
});

// ---------- Ek baar ka import ----------
router.post('/import-channel', adminGuard, async (req, res) => {
  try {
    const b = req.body || {};
    const channelUrl = normalizeChannelUrl(b.channelUrl);
    if (!channelUrl) return res.status(400).json({ message: 'Valid link do: https://whatsapp.com/channel/XXXX' });

    const posts = await fetchChannelPosts({
      channelUrl,
      maxPosts: clamp(b.maxPosts, 200, 1, 500),
      postedAfter: b.postedAfter || undefined,
    });
    if (!posts.length) {
      return res.status(404).json({ message: 'Koi post nahi mila (channel private/band ho sakta hai)' });
    }
    const summary = await importPosts(posts, { autoPublish: !!b.autoPublish });
    res.json({ ok: true, ...summary });
  } catch (e) { fail(res, e); }
});

// ---------- Auto-fetch (Vercel Cron: GET /api/cron/import-channels) ----------
cronRouter.get('/import-channels', cronOrAdmin, async (_req, res) => {
  try {
    const channels = await ImportChannel.find({ autoFetch: true }).sort({ lastFetchedAt: 1 }).lean(); // null pehle
    const budgetMs = (Number(process.env.CRON_BUDGET_SECONDS) || 50) * 1000;
    const started = Date.now();
    const results = [];

    for (const ch of channels) {
      if (Date.now() - started > budgetMs) {
        results.push({ channel: ch.channelUrl, skipped: 'time budget - agli baar' });
        continue;
      }
      try {
        const s = await runChannelImport(ch, { postedAfter: periodSince(ch.lastFetchedAt) });
        results.push({ channel: ch.channelUrl, fetched: s.fetched, imported: s.imported, skipped: s.skippedExisting, failed: s.failed.length });
      } catch (e) {
        await recordChannelError(ch, e);
        results.push({ channel: ch.channelUrl, error: String(e.message || e) });
      }
    }
    res.json({ ok: true, ran: results.length, results });
  } catch (e) { fail(res, e); }
});

export default router;
