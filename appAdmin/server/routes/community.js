import express from 'express';
import mongoose from 'mongoose';
import CommunityPost from '../models/CommunityPost.js';
import GeneratedImage from '../models/GeneratedImage.js';
import { protect } from '../middleware/auth.js';
import { reportPost } from '../lib/report.js';
import { visibleMatch } from '../lib/seedCommunity.js';
import { notifyUser } from '../lib/push.js';

const router = express.Router();
const adminOnly = (req, res) => {
  const role = String(req.user?.role || req.user?.accountType || '').toLowerCase();
  const allowedEmails = String(process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  const allowed = req.user?.isAdmin === true || ['admin', 'superadmin'].includes(role) || (req.user?.email && allowedEmails.includes(String(req.user.email).toLowerCase()));
  if (!allowed) res.status(403).json({ message: 'Admin access required.' });
  return !!allowed;
};

// Public community feed includes approved posts only.
router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));
    const items = await CommunityPost.find({ status: 'approved', ...visibleMatch(null) })
      .populate('creator', 'name avatar')
      .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean();
    res.json({ items: items.map((item) => ({ ...item, likeCount: item.likes?.length || 0 })), page });
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

// Share only an image already owned by the signed-in user. Posts go live immediately.
router.post('/', protect, async (req, res) => {
  try {
    const imageId = String(req.body?.imageId || '');
    const caption = String(req.body?.caption || '').trim().slice(0, 240);
    if (!mongoose.isValidObjectId(imageId)) return res.status(400).json({ message: 'Select a valid image from your Gallery.' });
    const image = await GeneratedImage.findOne({ _id: imageId, user: req.user._id, isCached: false }).select('imageUrl promptText');
    if (!image) return res.status(404).json({ message: 'That image was not found in your Gallery.' });
    const existing = await CommunityPost.findOne({ creator: req.user._id, generatedImage: image._id, status: { $in: ['pending', 'approved'] } });
    if (existing) return res.status(409).json({ message: 'You have already shared this image.' });
    const post = await CommunityPost.create({ creator: req.user._id, generatedImage: image._id, imageUrl: image.imageUrl, promptText: image.promptText, caption, status: 'approved' });
    res.status(201).json({ message: 'Shared.', postId: post._id, status: post.status });
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

router.post('/:id/report', protect, reportPost(CommunityPost));

router.get('/mine', protect, async (req, res) => {
  try {
    const items = await CommunityPost.find({ creator: req.user._id }).sort({ createdAt: -1 }).lean();
    res.json({ items: items.map((item) => ({ ...item, likeCount: item.likes?.length || 0 })) });
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

router.post('/:id/like', protect, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid community post.' });
    const post = await CommunityPost.findOne({ _id: req.params.id, status: 'approved' });
    if (!post) return res.status(404).json({ message: 'Community post not found.' });
    const index = post.likes.findIndex((id) => String(id) === String(req.user._id));
    if (index >= 0) post.likes.splice(index, 1);
    else post.likes.push(req.user._id);
    await post.save();
    res.json({ liked: index < 0, likeCount: post.likes.length });
    // Sirf like par (unlike par nahi), aur apni post khud like karne par nahi.
    if (index < 0 && String(post.creator) !== String(req.user._id)) {
      notifyUser(post.creator, {
        title: 'New like',
        body: `${req.user.name || 'Someone'} liked your post`,
        data: { screen: 'community' },
      }).catch(() => {});
    }
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

router.get('/admin/all', protect, async (req, res) => {
  if (!adminOnly(req, res)) return;
  try {
    const status = String(req.query.status || 'pending');
    const query = ['pending', 'approved', 'rejected'].includes(status) ? { status } : {};
    if (req.query.seed !== '1') query.isSeed = { $ne: true }; // automation posts stay out of moderation unless ?seed=1
    const items = await CommunityPost.find(query).select('+reports').populate('creator', 'name email avatar').sort({ createdAt: -1 }).limit(500).lean();
    res.json({ items: items.map((item) => ({ ...item, likeCount: item.likes?.length || 0 })) });
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

router.patch('/admin/:id/moderate', protect, async (req, res) => {
  if (!adminOnly(req, res)) return;
  try {
    const action = String(req.body?.action || '');
    if (!['approve', 'reject'].includes(action)) return res.status(400).json({ message: 'Choose approve or reject.' });
    const post = await CommunityPost.findByIdAndUpdate(req.params.id, { $set: { status: action === 'approve' ? 'approved' : 'rejected', moderatedAt: new Date(), ...(action === 'approve' && { openReports: 0 }) } }, { new: true });
    if (!post) return res.status(404).json({ message: 'Community post not found.' });
    res.json({ success: true, status: post.status });
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

export default router;
