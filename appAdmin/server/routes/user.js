import express from 'express';
import multer from 'multer';
import ImageKit from 'imagekit';
import User from '../models/User.js';
import { deleteAccountData } from '../lib/deleteAccount.js';
import { protect } from '../middleware/auth.js';
import DevicePushToken from '../models/DevicePushToken.js';
import Notification from '../models/Notification.js';
import { Expo } from 'expo-server-sdk';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) =>
    file.mimetype?.startsWith('image/')
      ? cb(null, true)
      : cb(new Error('Only image files are allowed')),
});

let imagekit;
function getImageKit() {
  if (!imagekit) {
    const { IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, IMAGEKIT_URL_ENDPOINT } = process.env;
    if (!IMAGEKIT_PUBLIC_KEY || !IMAGEKIT_PRIVATE_KEY || !IMAGEKIT_URL_ENDPOINT) return null;
    imagekit = new ImageKit({
      publicKey: IMAGEKIT_PUBLIC_KEY,
      privateKey: IMAGEKIT_PRIVATE_KEY,
      urlEndpoint: IMAGEKIT_URL_ENDPOINT,
    });
  }
  return imagekit;
}

async function storeAvatar(file) {
  const ik = getImageKit();
  if (!ik) throw new Error('ImageKit is not configured on the server.');
  const result = await ik.upload({
    file: file.buffer.toString('base64'),
    fileName: file.originalname || `avatar-${Date.now()}.jpg`,
    folder: '/prompt-foundry-avatars',
  });
  return result.url;
}

function publicUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    avatar: user.avatar || '',
    credits: user.credits,
    favorites: user.favorites,
  };
}

// Toggle favorite
// Device ka Expo push token is user se jodta hai (notifications ke liye).
router.post('/push-token', protect, async (req, res) => {
  try {
    const token = String(req.body?.token || '').trim();
    if (!Expo.isExpoPushToken(token)) return res.status(400).json({ message: 'Invalid push token.' });
    const platform = req.body?.platform === 'ios' ? 'ios' : 'android';
    // Ek token ek hi user ka hota hai: purane user se hata do.
    await User.updateMany({ pushTokens: token, _id: { $ne: req.user._id } }, { $pull: { pushTokens: token } });
    await User.updateOne({ _id: req.user._id }, { $addToSet: { pushTokens: token } });
    await DevicePushToken.findOneAndUpdate(
      { token },
      { $set: { userId: req.user._id, platform, active: true, lastSeenAt: new Date() } },
      { upsert: true }
    );
    res.json({ success: true });
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

// Logout par token hata do, taaki purane account ke notification is phone par na aayein.
router.delete('/push-token', protect, async (req, res) => {
  try {
    const token = String(req.body?.token || req.query?.token || '').trim();
    if (!token) return res.json({ success: true });
    await User.updateOne({ _id: req.user._id }, { $pull: { pushTokens: token } });
    await DevicePushToken.updateOne({ token, userId: req.user._id }, { $set: { userId: null } });
    res.json({ success: true });
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

// Notifications inbox: latest 50 + unread count.
router.get('/notifications', protect, async (req, res) => {
  try {
    const [items, unread] = await Promise.all([
      Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50).lean(),
      Notification.countDocuments({ userId: req.user._id, read: false }),
    ]);
    res.json({ items, unread });
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

router.get('/notifications/unread-count', protect, async (req, res) => {
  try {
    const unread = await Notification.countDocuments({ userId: req.user._id, read: false });
    res.json({ unread });
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

router.post('/notifications/read-all', protect, async (req, res) => {
  try {
    await Notification.updateMany({ userId: req.user._id, read: false }, { $set: { read: true } });
    res.json({ success: true });
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

router.delete('/notifications', protect, async (req, res) => {
  try {
    await Notification.deleteMany({ userId: req.user._id });
    res.json({ success: true });
  } catch (error) { res.status(500).json({ message: 'Something went wrong. Please try again.' }); }
});

router.post('/favorites/:promptId', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    const promptId = req.params.promptId;

    const index = user.favorites.indexOf(promptId);
    if (index > -1) {
      user.favorites.splice(index, 1);
    } else {
      user.favorites.push(promptId);
    }

    await user.save();
    const updatedUser = await User.findById(req.user._id).select('-password -pushTokens').populate('favorites');
    res.json(updatedUser);
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Get favorites
router.get('/favorites', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate('favorites');
    res.json(user.favorites);
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Update profile (name)
router.patch('/profile', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const name = String(req.body.name || '').trim();
    if (!name || name.length < 2) {
      return res.status(400).json({ message: 'Name must be at least 2 characters' });
    }
    if (name.length > 60) {
      return res.status(400).json({ message: 'Name is too long' });
    }

    user.name = name;
    await user.save();
    res.json(publicUser(user));
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Upload / change profile avatar
router.post('/avatar', protect, upload.single('avatar'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Avatar image is required' });

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const url = await storeAvatar(req.file);
    user.avatar = url;
    await user.save();
    res.json(publicUser(user));
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Delete own account permanently
router.delete('/account', protect, async (req, res) => {
  try {
    await deleteAccountData(req.user._id);
    res.json({ message: 'Account deleted successfully' });
  } catch (error) {
    console.error('Account deletion failed:', error.message);
    res.status(500).json({ message: 'Could not delete the account. Please try again.' });
  }
});

export default router;
