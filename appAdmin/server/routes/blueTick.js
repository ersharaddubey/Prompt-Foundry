import express from 'express';
import DoorProgress from '../models/DoorProgress.js';
import { protect } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { addAdFreeHours } from '../lib/referral.js';

const router = express.Router();
const DAY = 24 * 60 * 60 * 1000;
const PENALTY = 5;
const MILESTONES = [10, 25, 50, 100];
const MILESTONE_ADFREE_HOURS = { 10: 1, 25: 2, 50: 6, 100: 24 };
const THEMES = ['#3978E8', '#8B5CF6', '#EC4899', '#F97316', '#14B8A6', '#EAB308', '#EF4444', '#64748B'];
const SHARE_PLATFORMS = new Set(['whatsapp', 'instagram', 'other']);

const wrap = (fn) => (req, res) => fn(req, res).catch((error) => {
  console.error('Blue Tick progress error:', error.message);
  res.status(500).json({ message: 'Could not update challenge progress.' });
});

const dayKey = (d = new Date()) => {
  const x = new Date(d);
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}-${String(x.getUTCDate()).padStart(2, '0')}`;
};

const prevDayKey = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dayKey(dt);
};

const serialize = (p, extras = {}) => {
  const totalCompleted = p.totalCompleted || 0;
  const level = Math.floor(totalCompleted / 100) + 1;
  const today = dayKey();
  const platformsToday = p.shareRecoverDay === today ? (p.shareRecoverPlatforms || []) : [];
  return {
    opened: p.opened,
    pending: p.pending,
    lastAt: p.lastAt ? new Date(p.lastAt).getTime() : 0,
    totalCompleted,
    completed: totalCompleted >= 100,
    level,
    cycleCompleted: totalCompleted % 100,
    themeColor: p.themeColor,
    needsThemeChoice: totalCompleted > 0 && totalCompleted % 100 === 0 && p.themeAwardedAtTotal !== totalCompleted,
    streak: p.streak || 0,
    longestStreak: p.longestStreak || 0,
    softWarning: !!extras.softWarning,
    hoursLeft: extras.hoursLeft ?? null,
    milestoneJustHit: extras.milestoneJustHit ?? null,
    milestonesClaimed: p.milestonesClaimed || [],
    recoverableDays: p.recoverableDays || 0,
    freezeTokens: p.freezeTokens || 0,
    sharePlatformsToday: platformsToday,
    canShareRecover: (p.recoverableDays || 0) > 0,
    streakBeforeBreak: p.streakBeforeBreak || 0,
    bonusAvailable: extras.bonusAvailable ?? (p.lastBonusDay !== today),
    lastBonusDay: p.lastBonusDay || null,
    adFreeHoursGranted: extras.adFreeHoursGranted ?? null,
  };
};

async function applyIdlePenalty(p) {
  if (!p.lastAt || p.pending || p.opened >= 100) return { softWarning: false };
  const idleMs = Date.now() - new Date(p.lastAt).getTime();
  const missed = Math.floor(idleMs / DAY);
  if (missed <= 0) return { softWarning: false };

  if (missed === 1) {
    if (!p.softWarnedAt) {
      p.softWarnedAt = new Date();
      await p.save();
    }
    return { softWarning: true };
  }

  let hardDays = missed - 1;
  const freeze = p.freezeTokens || 0;
  const usedFreeze = Math.min(freeze, hardDays);
  if (usedFreeze > 0) {
    p.freezeTokens = freeze - usedFreeze;
    hardDays -= usedFreeze;
  }

  if (hardDays <= 0) {
    p.lastAt = new Date(new Date(p.lastAt).getTime() + missed * DAY);
    p.softWarnedAt = null;
    await p.save();
    return { softWarning: false };
  }

  if ((p.streak || 0) > 0) {
    p.streakBeforeBreak = p.streak;
  }
  p.opened = Math.max(0, p.opened - hardDays * PENALTY);
  p.lastAt = new Date(new Date(p.lastAt).getTime() + missed * DAY);
  p.softWarnedAt = null;
  p.streak = 0;
  p.recoverableDays = (p.recoverableDays || 0) + hardDays;
  await p.save();
  return { softWarning: false };
}

async function getProgress(userId) {
  let p = await DoorProgress.findOne({ user: userId });
  if (!p) p = await DoorProgress.create({ user: userId });
  await applyIdlePenalty(p);
  return p;
}

function updateStreak(p) {
  const today = dayKey();
  if (p.lastCompleteDay === today) return;
  if (p.lastCompleteDay && p.lastCompleteDay === prevDayKey(today)) {
    p.streak = (p.streak || 0) + 1;
  } else {
    p.streak = 1;
  }
  p.longestStreak = Math.max(p.longestStreak || 0, p.streak);
  p.lastCompleteDay = today;
}

function detectMilestone(totalCompleted, claimed) {
  const cyclePos = totalCompleted % 100;
  const hit = cyclePos === 0 && totalCompleted > 0 ? 100 : cyclePos;
  if (MILESTONES.includes(hit) && !(claimed || []).includes(hit)) return hit;
  return null;
}

router.get('/progress', protect, wrap(async (req, res) => {
  const p = await getProgress(req.user._id);
  const lastAt = p.lastAt ? new Date(p.lastAt).getTime() : 0;
  const hoursLeft = lastAt ? Math.max(1, Math.ceil((lastAt + DAY - Date.now()) / 3600000)) : null;
  const soft = !!(p.softWarnedAt && !p.pending && p.opened < 100);
  res.json(serialize(p, { softWarning: soft, hoursLeft }));
}));

router.post('/open', protect, rateLimit({ name: 'blue-tick-open', max: 30, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }), wrap(async (req, res) => {
  const p = await getProgress(req.user._id);
  if (p.pending) return res.status(409).json({ message: 'Finish your current task first.' });
  if (p.opened >= 100) return res.status(409).json({ message: 'All 100 doors of this challenge are complete.' });
  p.opened += 1;
  p.pending = true;
  p.lastAt = new Date();
  p.softWarnedAt = null;
  await p.save();
  res.json(serialize(p));
}));

router.post('/complete', protect, rateLimit({ name: 'blue-tick-complete', max: 60, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }), wrap(async (req, res) => {
  const day = Number(req.body?.day);
  if (!Number.isInteger(day) || day < 1 || day > 100) return res.status(400).json({ message: 'Invalid door number.' });
  const p = await getProgress(req.user._id);
  if (!p.pending || p.opened !== day) return res.status(409).json({ message: 'This door is not waiting for completion.' });
  p.pending = false;
  p.totalCompleted += 1;
  p.lastAt = new Date();
  p.softWarnedAt = null;
  updateStreak(p);

  const milestoneJustHit = detectMilestone(p.totalCompleted, p.milestonesClaimed);
  if (milestoneJustHit) {
    p.milestonesClaimed = [...(p.milestonesClaimed || []), milestoneJustHit];
  }

  if (p.opened === 100) p.opened = 0;
  await p.save();

  let adFreeHoursGranted = null;
  if (milestoneJustHit && MILESTONE_ADFREE_HOURS[milestoneJustHit]) {
    adFreeHoursGranted = MILESTONE_ADFREE_HOURS[milestoneJustHit];
    await addAdFreeHours(req.user._id, adFreeHoursGranted).catch((e) => console.error('Milestone ad-free failed:', e.message));
  }

  res.json(serialize(p, { milestoneJustHit, adFreeHoursGranted }));
}));

router.patch('/theme', protect, wrap(async (req, res) => {
  const color = String(req.body?.color || '').toUpperCase();
  if (!THEMES.includes(color)) return res.status(400).json({ message: 'Choose one of the available challenge colours.' });
  const p = await getProgress(req.user._id);
  const total = p.totalCompleted || 0;
  if (!total || total % 100 !== 0) return res.status(403).json({ message: 'Theme colour unlocks after every 100 completed doors.' });
  if (p.themeAwardedAtTotal === total) return res.status(409).json({ message: 'This milestone theme has already been selected.' });
  p.themeColor = color;
  p.themeAwardedAtTotal = total;
  await p.save();
  res.json(serialize(p));
}));

router.post('/share-recover', protect, rateLimit({ name: 'blue-tick-share', max: 20, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }), wrap(async (req, res) => {
  const platform = String(req.body?.platform || '').toLowerCase().trim();
  if (!SHARE_PLATFORMS.has(platform)) {
    return res.status(400).json({ message: 'Share on whatsapp, instagram, or other.' });
  }
  const p = await getProgress(req.user._id);
  if (!(p.recoverableDays > 0)) {
    return res.status(409).json({ message: 'Nothing to recover. No closed doors pending share recovery.' });
  }

  const today = dayKey();
  if (p.shareRecoverDay !== today) {
    p.shareRecoverDay = today;
    p.shareRecoverPlatforms = [];
  }
  const used = p.shareRecoverPlatforms || [];
  if (used.includes(platform)) {
    return res.status(409).json({ message: `You already recovered with ${platform} today. Share on another app for 1 more day.` });
  }

  p.shareRecoverPlatforms = [...used, platform];
  p.recoverableDays = Math.max(0, (p.recoverableDays || 0) - 1);
  p.opened = Math.min(100, (p.opened || 0) + PENALTY);
  const target = p.streakBeforeBreak || 0;
  if (target > 0) {
    p.streak = Math.min(target, (p.streak || 0) + 1);
    p.longestStreak = Math.max(p.longestStreak || 0, p.streak);
  }
  p.lastAt = new Date();
  await p.save();
  res.json(serialize(p));
}));

router.post('/bonus', protect, rateLimit({ name: 'blue-tick-bonus', max: 10, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }), wrap(async (req, res) => {
  const p = await getProgress(req.user._id);
  const today = dayKey();
  if (p.lastBonusDay === today) {
    return res.status(409).json({ message: 'Daily bonus already claimed. Come back tomorrow.' });
  }
  p.lastBonusDay = today;
  p.freezeTokens = (p.freezeTokens || 0) + 1;
  await p.save();
  await addAdFreeHours(req.user._id, 1).catch(() => {});
  res.json(serialize(p, { bonusAvailable: false, bonusReward: { freeze: 1, adFreeHours: 1 } }));
}));

export default router;
