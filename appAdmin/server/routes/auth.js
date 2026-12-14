import express from 'express';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import ImageKit from 'imagekit';
import User from '../models/User.js';
import Story from '../models/Story.js';
import GeneratedImage from '../models/GeneratedImage.js';
import GenerationJob from '../models/GenerationJob.js';
import CommunityPost from '../models/CommunityPost.js';
import { resolveImageKitFileId } from '../utils/imagekitFiles.js';
import { protect } from '../middleware/auth.js';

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
  return result;
}

function publicUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    avatar: user.avatar || '',
    credits: user.credits,
    dailyCredits: user.dailyCredits,
    favorites: user.favorites,
  };
}

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });
};


// Register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Please fill all fields' });
    }

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }

    const user = await User.create({ name, email, password });

    res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      avatar: user.avatar || '',
      credits: user.credits,
      dailyCredits: user.dailyCredits,
      token: generateToken(user._id),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (user && (await user.comparePassword(password))) {
      res.json({
        _id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar || '',
        credits: user.credits,
        dailyCredits: user.dailyCredits,
        favorites: user.favorites,
        token: generateToken(user._id),
      });
    } else {
      res.status(401).json({ message: 'Invalid email or password' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get me
router.get('/me', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'No token' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password').populate('favorites');
    if (!user) return res.status(404).json({ message: 'User not found' });

    res.json(user);
  } catch (error) {
    res.status(401).json({ message: 'Not authorized' });
  }
});

// Update profile name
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
    res.status(500).json({ message: error.message });
  }
});

// Upload avatar
router.post('/avatar', protect, upload.single('avatar'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Avatar image is required' });

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const uploaded = await storeAvatar(req.file);
    if (user.avatarFileId && user.avatarFileId !== uploaded.fileId) {
      user.avatarCleanupFileIds = [...new Set([...(user.avatarCleanupFileIds || []), user.avatarFileId])];
    }
    user.avatar = uploaded.url;
    user.avatarFileId = uploaded.fileId || '';
    user.avatarFilePath = uploaded.filePath || '';
    await user.save();
    const pendingAvatarIds = [...(user.avatarCleanupFileIds || [])];
    for (const oldFileId of pendingAvatarIds) {
      try {
        await getImageKit().deleteFile(oldFileId);
        user.avatarCleanupFileIds = user.avatarCleanupFileIds.filter((id) => id !== oldFileId);
      } catch (cleanupError) {
        if (cleanupError?.statusCode === 404 || cleanupError?.response?.status === 404) {
          user.avatarCleanupFileIds = user.avatarCleanupFileIds.filter((id) => id !== oldFileId);
        }
      }
    }
    await user.save();
    res.json(publicUser(user));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Delete account
router.delete('/account', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const [stories, images] = await Promise.all([
      Story.find({ owner: user._id }).select('_id storageFileId').lean(),
      GeneratedImage.find({ user: user._id, isCached: false }).select('_id storageFileId storagePath imageUrl').lean(),
    ]);

    // Do not remove the account or database records if an old media record cannot
    // be mapped safely to its cloud asset. This prevents silent orphaning/data loss.
    const ik = getImageKit();
    if ((stories.length || images.length || user.avatar || user.avatarCleanupFileIds?.length) && !ik) return res.status(503).json({ message: 'ImageKit is unavailable. Your account and data were not deleted.' });
    for (const image of images) {
      if (!image.storageFileId) {
        const fileId = await resolveImageKitFileId(ik, { filePath: image.storagePath, url: image.imageUrl });
        if (fileId) await GeneratedImage.updateOne({ _id: image._id }, { $set: { storageFileId: fileId } });
        image.storageFileId = fileId || '';
      }
    }
    if (user.avatar && !user.avatarFileId) {
      const fileId = await resolveImageKitFileId(ik, { filePath: user.avatarFilePath, url: user.avatar, fallbackFolder: '/prompt-foundry-avatars' });
      if (fileId) { user.avatarFileId = fileId; await user.save(); }
    }
    const missingStoryFiles = stories.filter((item) => !item.storageFileId);
    const missingImageFiles = images.filter((item) => !item.storageFileId);
    if (missingStoryFiles.length || missingImageFiles.length || (user.avatar && !user.avatarFileId)) {
      return res.status(409).json({
        message: 'Account deletion is paused because some older cloud images are missing their file IDs. Your account and data are safe; media metadata must be repaired first.',
        storiesMissingCloudIds: missingStoryFiles.length,
        galleryImagesMissingCloudIds: missingImageFiles.length,
        avatarMissingCloudId: !!(user.avatar && !user.avatarFileId),
      });
    }

    const cloudIds = [...stories.map((item) => item.storageFileId), ...images.map((item) => item.storageFileId), ...(user.avatarFileId ? [user.avatarFileId] : []), ...(user.avatarCleanupFileIds || [])];
    for (const fileId of [...new Set(cloudIds)]) {
      try {
        await ik.deleteFile(fileId);
      } catch (cloudError) {
        if (cloudError?.statusCode !== 404 && cloudError?.response?.status !== 404) {
          return res.status(503).json({ message: 'Cloud cleanup failed. Your account and database records were preserved; please retry account deletion.' });
        }
      }
    }

    await Promise.all([
      Story.deleteMany({ owner: user._id }),
      GeneratedImage.deleteMany({ user: user._id, isCached: false }),
      GenerationJob.deleteMany({ user: user._id }),
      CommunityPost.deleteMany({ creator: user._id }),
    ]);
    await User.findByIdAndDelete(req.user._id);
    res.json({ message: 'Account and associated Prompt Foundry data deleted successfully.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
