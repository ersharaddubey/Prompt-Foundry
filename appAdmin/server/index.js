import 'dotenv/config';
import rewardRoutes from './routes/rewards.js';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import User from './models/User.js';
import authRoutes from './routes/auth.js';
import promptRoutes from './routes/prompts.js';
import userRoutes from './routes/user.js';
import generateRoutes from './routes/generate.js';
import promoRoutes from './routes/promo.js';
import categoryRoutes from './routes/categories.js';
import bannerRoutes from './routes/banners.js';
import communityRoutes from './routes/community.js';
import communityFeedRoutes from './routes/communityFeed.js';
import blueTickRoutes from './routes/blueTick.js';
import hiddenSideRoutes from './routes/hiddenSide.js';
import storiesRoutes, { storyCronRouter } from './routes/stories.js';
import inviteRoutes from './routes/invite.js';
import shortLinkRoutes from './routes/shortLink.js';
import shareLinkRoutes from './routes/shareLink.js';
import followRoutes from './routes/follow.js';
import adminRoutes from './routes/admin.js';
import adminAnalyticsRoutes from './routes/adminAnalytics.js';
import adminNotificationRoutes from './routes/adminNotifications.js';
import waImportRoutes, { cronRouter as waImportCronRoutes } from './routes/waImport.js';
import { seedCronRouter } from './routes/seedCommunity.js';
import stylesRoutes from './routes/styles.js';
import adConfigRoutes from './routes/adConfig.js';
import appConfigRoutes from './routes/appConfig.js';
import { floodGuard } from './middleware/flood.js';
import { isAdminUser } from './middleware/adminOnly.js';
import { clearCache } from './lib/cache.js';
import { LOGIN_ERROR } from './lib/messages.js';

const app = express();
const PORT = process.env.PORT || 5001;
app.set('trust proxy', 1);

let cached = global.mongoose;
if (!cached) {
  cached = global.mongoose = { conn: null, promise: null };
}

async function connectDB() {
  if (cached.conn) return cached.conn;
  if (!cached.promise) {
    cached.promise = mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 20000,
    }).then((mongoose) => mongoose).catch((error) => {
      cached.promise = null;
      throw error;
    });
  }
  cached.conn = await cached.promise;
  return cached.conn;
}

let testUserSetupPromise;
async function ensureTestUser() {
  if (String(process.env.FREE_TESTING_MODE || '').toLowerCase() !== 'true') return;
  const email = String(process.env.TEST_USER_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.TEST_USER_PASSWORD || '');
  if (!email || !password) {
    console.warn('Free testing mode is enabled, but TEST_USER_EMAIL or TEST_USER_PASSWORD is missing.');
    return;
  }
  if (!testUserSetupPromise) {
    testUserSetupPromise = (async () => {
      let user = await User.findOne({ email });
      if (!user) {
        user = await User.create({ name: 'Prompt Foundry Tester', email, password, credits: 0 });
        console.log(`Created dedicated free testing account: ${email}`);
      } else {
        const passwordMatches = await user.comparePassword(password);
        if (!passwordMatches || user.name !== 'Prompt Foundry Tester') {
          user.password = password;
          user.name = 'Prompt Foundry Tester';
          await user.save();
        }
      }
    })().catch((error) => {
      testUserSetupPromise = null;
      console.error('Could not provision test account:', error.message);
      throw error;
    });
  }
  await testUserSetupPromise;
}

// Set CORS_ORIGINS (comma separated, e.g. your admin panel URL) to restrict browsers; the mobile app sends no Origin.
const corsOrigins = String(process.env.CORS_ORIGINS || '').split(',').map((x) => x.trim()).filter(Boolean);
app.use(cors(corsOrigins.length ? { origin: corsOrigins } : undefined));
app.use(floodGuard);
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

app.use(async (req, res, next) => {
  try {
    await connectDB();
    await ensureTestUser();
    next();
  } catch (err) {
    console.error('DB error:', err);
    res.status(500).json({ message: req.path === '/api/auth/login' ? LOGIN_ERROR : 'Database connection failed' });
  }
});

// Admin ke badlav ke baad cache turant saaf.
app.use((req, res, next) => {
  if (req.method !== 'GET') res.on('finish', () => { if (res.statusCode < 400 && isAdminUser(req.user)) clearCache(); });
  next();
});

app.use('/api/auth', authRoutes);
app.use('/api/prompts', promptRoutes);
app.use('/api/user', userRoutes);
app.use('/api/generate', generateRoutes);
app.use('/api/promo', promoRoutes);
app.use('/api/rewards', rewardRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/styles', stylesRoutes);
app.use('/api/ad-config', adConfigRoutes);
app.use('/api/app-config', appConfigRoutes);
app.use('/api/banners', bannerRoutes);
app.use('/api/community', communityFeedRoutes);
app.use('/api/blue-tick', blueTickRoutes);
app.use('/api/hidden-side', hiddenSideRoutes);
app.use('/api/community', communityRoutes);
app.use('/api/stories', storiesRoutes);
app.use('/api/follow', followRoutes);
app.use('/api/invite', inviteRoutes);
// Short public links: /r/<profileId> (refer) and /s/<code> (shared images). /api/... kept so old links still work.
app.use(['/api/r', '/r'], shortLinkRoutes);
app.use(['/api/s', '/s'], shareLinkRoutes);
app.use('/api/cron', storyCronRouter);
app.use('/api/admin/analytics', adminAnalyticsRoutes);
app.use('/api/admin/notifications', adminNotificationRoutes);
app.use('/api/admin/wa-import', waImportRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/cron', waImportCronRoutes);
app.use('/api/cron', seedCronRouter);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.json({ message: 'somyalaya Clone API is running 🚀' });
});

if (process.env.VERCEL !== '1') {
  connectDB().then(ensureTestUser).then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
    });

    if (process.env.SEED_COMMUNITY_AUTO === '1') {
      const runSeed = () => import('./lib/seedCommunity.js').then((m) => m.runSeedCycle()).then((r) => console.log('Community seed:', JSON.stringify(r))).catch((e) => console.error('Community seed failed:', e.message));
      runSeed();
      setInterval(runSeed, 6 * 60 * 60 * 1000);
    }
  });
}

export default app;
