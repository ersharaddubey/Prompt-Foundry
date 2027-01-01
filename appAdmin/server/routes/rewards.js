import express from 'express';
import expressRateLimit from 'express-rate-limit';
import RewardUse from '../models/RewardUse.js';
import User from '../models/User.js';
import DoorTeam from '../models/DoorTeam.js';
import DoorProgress from '../models/DoorProgress.js';
import { protect } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import AdConfig from '../models/AdConfig.js';
import RewardTxn from '../models/RewardTxn.js';
import { rewardSettings } from '../lib/rewardSettings.js';
import { verifySsv } from '../lib/admobSsv.js';
import { addAdFreeHours } from '../lib/referral.js';

const router = express.Router();
const loadRewards = async () => {
  const s = rewardSettings(await AdConfig.findOne({ key: 'banner' }).lean());
  return {
    limits: { ...LIMITS, points: s.rewardLimitPoints, interstitial: s.rewardLimitInterstitial },
    costs: { adfree: s.costAdfree, freeze: s.costFreeze, theme: s.costTheme },
  };
};
// false = aaj ki limit poori.
const grant = async (uid, type) => {
  const max = (await loadRewards()).limits[type];
  if (!(max > 0)) return false;
  // Limit poori ho to upsert duplicate key par fail hota hai.
  try {
    await RewardUse.findOneAndUpdate(
      { user: uid, day: today(), type, count: { $lt: max } },
      { $inc: { count: 1 } },
      { upsert: true },
    );
  } catch (e) {
    if (e.code === 11000) return false;
    throw e;
  }
  if (type === 'points') {
    await User.updateOne({ _id: uid }, { $inc: { rewardPoints: 1 } });
  } else if (type === 'freeze') {
    await addFreeze(uid);
    return true;
  } else {
    await addAdFreeHours(uid, 1);
  }
  return true;
};

const addFreeze = async (uid) => {
  const team = await DoorTeam.findOneAndUpdate({ 'members.user': uid }, { $inc: { freezeTokens: 1 } });
  if (!team) await DoorProgress.updateOne({ user: uid }, { $inc: { freezeTokens: 1 } }, { upsert: true });
};

// 1 watched ad = 1 point. Limits and prices come from the admin panel.

// Rewarded aur rewarded interstitial ke unit numbers.
const AD_UNITS = ['2527605618', '4948242051'];
router.get('/ssv', expressRateLimit({ windowMs: 15 * 60 * 1000, limit: 5000 }), async (req, res) => {
  try {
    const config = await AdConfig.findOne({ key: 'banner' }).select('rewardProvider').lean();
    if (config?.rewardProvider && config.rewardProvider !== 'admob') return res.send('ignored');
    const params = await verifySsv(req.originalUrl.split('?')[1] || '');
    if (!params) return res.status(403).send('bad signature');
    const uid = params.get('user_id');
    const type = params.get('custom_data');
    const txn = params.get('transaction_id');
    // AdMob console ka "verify URL" bina user ke aata hai.
    if (!/^[a-f0-9]{24}$/.test(uid || '') || !Object.hasOwn(LIMITS, type) || !txn || !AD_UNITS.includes(params.get('ad_unit'))) return res.send('ignored');
    const user = await User.findById(uid).select('_id').lean();
    if (!user || (type === 'bonus' && !(await bonusTaken(user._id)))) return res.send('ignored');
    try {
      await RewardTxn.create({ _id: txn });
    } catch (e) {
      if (e.code === 11000) return res.send('duplicate');
      throw e;
    }
    try {
      await grant(user._id, type);
    } catch (e) {
      await RewardTxn.deleteOne({ _id: txn });
      throw e;
    }
    res.send('ok');
  } catch (_) {
    res.status(500).send('error');
  }
});

// IP par mota guard (mobile network me kai user ek IP par hote hain); asli limit niche user ke hisaab se.
router.use(expressRateLimit({ windowMs: 15 * 60 * 1000, limit: 1000, standardHeaders: true, legacyHeaders: false }));
const limiter = (name, max) => rateLimit({ name, max, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) });
const LIMITS = { adfree: 3, freeze: 1, bonus: 1, interstitial: 2, points: 10 };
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
    User.findById(uid).select('adFreeUntil rewardPoints bonusThemes').lean(),
    bonusTaken(uid),
  ]);
  const used = Object.fromEntries(rows.map((r) => [r.type, r.count]));
  const { limits, costs } = await loadRewards();
  return { limits, used, bonusTaken: bonus, adFreeUntil: user?.adFreeUntil || null,
    points: user?.rewardPoints || 0, bonusThemes: user?.bonusThemes || 0, costs };
};

router.get('/', protect, limiter('rewards-read', 300), async (req, res) => {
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
    if (type === 'bonus' && !(await bonusTaken(uid))) return res.status(400).json({ message: 'Claim the Blue Tick daily bonus first' });

    const adConfig = await AdConfig.findOne({ key: 'banner' }).select('rewardProvider rewardSsv').lean();
    if (adConfig?.rewardProvider && adConfig.rewardProvider !== 'admob') {
      return res.status(403).json({ message: 'Selected ad network does not support verified rewarded video yet' });
    }
    if (adConfig?.rewardSsv) {
      return res.status(403).json({ message: 'Reward Google verification se aayega' });
    }
    if (!(await grant(uid, type))) return res.status(429).json({ message: 'You’ve reached today’s limit' });
    res.json(await status(uid));
  } catch (_) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

router.post('/redeem', protect, limiter('rewards-redeem', 30), async (req, res) => {
  try {
    const uid = req.user._id;
    const item = String(req.body?.item || '');
    const { costs } = await loadRewards();
    if (!Object.hasOwn(costs, item) || !(costs[item] > 0)) return res.status(400).json({ message: 'Unknown reward' });
    // The balance check and the deduction are one atomic update.
    const paid = await User.findOneAndUpdate(
      { _id: uid, rewardPoints: { $gte: costs[item] } },
      { $inc: { rewardPoints: -costs[item], ...(item === 'theme' && { bonusThemes: 1 }) } },
    );
    if (!paid) return res.status(400).json({ message: 'Not enough points' });
    if (item === 'adfree') await addAdFreeHours(uid, 1);
    if (item === 'freeze') await addFreeze(uid);
    res.json(await status(uid));
  } catch (_) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

export default router;
