import express from 'express';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import Broadcast from '../models/Broadcast.js';
import { adminGuard } from '../middleware/adminOnly.js';
import { getAllPushTokens, sendExpoPushBulk } from '../lib/push.js';

const router = express.Router();
router.use(adminGuard);

// Admin ke bheje hue messages (newest first).
router.get('/', async (_req, res) => {
  try {
    res.json(await Broadcast.find().sort({ createdAt: -1 }).limit(100).lean());
  } catch (e) {
    console.error('Admin notification failed:', e);
    res.status(500).json({ message: 'Something went wrong' });
  }
});

// Sabhi users ko message: app ke Notifications tab me save + push.
router.post('/', async (req, res) => {
  try {
    const title = String(req.body?.title || '').trim().slice(0, 80);
    const body = String(req.body?.body || '').trim().slice(0, 500);
    if (!title || !body) return res.status(400).json({ message: 'Title and message are required' });

    const data = { screen: 'broadcast' };

    // 1) Har user ke inbox me save (blocked users ko chhodkar).
    let recipients = 0;
    let batch = [];
    const flush = async () => {
      if (!batch.length) return;
      await Notification.insertMany(batch, { ordered: false });
      recipients += batch.length;
      batch = [];
    };
    for await (const u of User.find({ isBlocked: { $ne: true } }).select('_id').lean().cursor()) {
      batch.push({ userId: u._id, title, body, data });
      if (batch.length >= 1000) await flush();
    }
    await flush();

    // 2) Push sabhi registered devices par.
    const push = await sendExpoPushBulk(await getAllPushTokens(), { title, body, data });

    const doc = await Broadcast.create({
      title,
      body,
      recipients,
      sentCount: push.sentCount,
      failedCount: push.failedCount,
      error: push.error || '',
      createdBy: req.user._id,
    });
    res.status(201).json(doc);
  } catch (e) {
    console.error('Admin notification failed:', e);
    res.status(500).json({ message: 'Something went wrong' });
  }
});

export default router;
