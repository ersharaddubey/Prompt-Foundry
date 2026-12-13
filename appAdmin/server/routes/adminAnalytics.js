import express from 'express';
import { protect } from '../middleware/auth.js';
import User from '../models/User.js';
import Prompt from '../models/Prompt.js';
import GeneratedImage from '../models/GeneratedImage.js';
import CommunityPost from '../models/CommunityPost.js';

const router = express.Router();
const adminOnly = (req, res) => {
  const role = String(req.user?.role || req.user?.accountType || '').toLowerCase();
  const allowedEmails = String(process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  const allowed = req.user?.isAdmin === true || ['admin', 'superadmin'].includes(role) || (req.user?.email && allowedEmails.includes(String(req.user.email).toLowerCase()));
  if (!allowed) res.status(403).json({ message: 'Admin access required. Configure ADMIN_EMAILS on the API server.' });
  return !!allowed;
};

router.get('/', protect, async (req, res) => {
  if (!adminOnly(req, res)) return;
  try {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [users, prompts, generatedImages, pendingCommunity, approvedCommunity, recentGenerations, topPrompts] = await Promise.all([
      User.countDocuments({}),
      Prompt.countDocuments({}),
      GeneratedImage.countDocuments({ isCached: false }),
      CommunityPost.countDocuments({ status: 'pending' }),
      CommunityPost.countDocuments({ status: 'approved' }),
      GeneratedImage.aggregate([
        { $match: { isCached: false, createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      Prompt.find({}).sort({ uses: -1, likes: -1 }).limit(5).select('title uses likes').lean(),
    ]);
    res.json({ users, prompts, generatedImages, pendingCommunity, approvedCommunity, recentGenerations, topPrompts, rangeDays: 7 });
  } catch (error) { res.status(500).json({ message: error.message || 'Could not load analytics.' }); }
});

export default router;
