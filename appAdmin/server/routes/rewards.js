import express from 'express';
import expressRateLimit from 'express-rate-limit';
import RewardUse from '../models/RewardUse.js';
import User from '../models/User.js';
import DoorTeam from '../models/DoorTeam.js';
import DoorProgress from '../models/DoorProgress.js';
import { protect } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { addAdFreeHours } from '../lib/referral.js';

const router = express.Router();
// IP par mota guard (mobile network me kai user ek IP par hote hain); asli limit niche user ke hisaab se.
router.use(expressRateLimit({ windowMs: 15 * 60 * 1000, limit: 1000, standardHeaders: true, legacyHeaders: false }));
const limiter = (name, max) => rateLimit({ name, max, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) });
const LIMITS = { adfree: 3, freeze: 1, bonus: 1 };
// IST ka din.
const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

const bonusTaken = async (uid) => {
  const doc = (await DoorTeam.findOne({ 'members.user': uid }).select('lastBonusDay').lean())
    || (await DoorProgress.findOne({ user: uid }).select('lastBonusDay').lean());
  // Blue Tick ka din UTC se chalta hai.
  return doc?.lastBonusDay === new Date().toISOString().slice(0, 10);
};

const status = async (uid) => {
  const [rows, user, bonus] = await Promise.all([
    RewardUse.find({ user: uid, day: today() }).lean(),
    User.findById(uid).select('adFreeUntil').lean(),
    bonusTaken(uid),
  ]);
  const used = Object.fromEntries(rows.map((r) => [r.type, r.count]));
  return { limits: LIMITS, used, bonusTaken: bonus, adFreeUntil: user?.adFreeUntil || null };
};

router.get('/', protect, limiter('rewards-read', 120), async (req, res) => {
  try {
    res.json(await status(req.user._id));
  } catch (_) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

router.post('/claim', protect, limiter('rewards-claim', 20), async (req, res) => {
  try {
    const uid = req.user._id;
    const type = String(req.body?.type || '');
    if (!Object.hasOwn(LIMITS, type)) return res.status(400).json({ message: 'Unknown reward' });
    if (type === 'bonus' && !(await bonusTaken(uid))) return res.status(400).json({ message: 'Pehle Blue Tick ka daily bonus claim karo' });

    // Limit poori ho to upsert duplicate key par fail hota hai.
    try {
      await RewardUse.findOneAndUpdate(
        { user: uid, day: today(), type, count: { $lt: LIMITS[type] } },
        { $inc: { count: 1 } },
        { upsert: true },
      );
    } catch (e) {
      if (e.code === 11000) return res.status(429).json({ message: 'Aaj ki limit poori ho gayi' });
      throw e;
    }

    if (type === 'freeze') {
      const team = await DoorTeam.findOneAndUpdate({ 'members.user': uid }, { $inc: { freezeTokens: 1 } });
      if (!team) await DoorProgress.updateOne({ user: uid }, { $inc: { freezeTokens: 1 } }, { upsert: true });
    } else {
      await addAdFreeHours(uid, 1);
    }
    res.json(await status(uid));
  } catch (_) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

export default router;
