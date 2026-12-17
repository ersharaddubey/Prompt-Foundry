import express from 'express';
import mongoose from 'mongoose';
import DoorProgress from '../models/DoorProgress.js';
import { protect } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = express.Router();
const DAY = 24 * 60 * 60 * 1000;
const PENALTY = 5;
const THEMES = ['#3978E8', '#8B5CF6', '#EC4899', '#F97316', '#14B8A6', '#EAB308', '#EF4444', '#64748B'];
const wrap = (fn) => (req, res) => fn(req, res).catch((error) => {
  console.error('Blue Tick progress error:', error.message);
  res.status(500).json({ message: 'Could not update challenge progress.' });
});
const serialize = (p) => {
  const totalCompleted = p.totalCompleted || 0;
  const level = Math.floor(totalCompleted / 100) + 1;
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
  };
};
async function getProgress(userId) {
  let p = await DoorProgress.findOne({ user: userId });
  if (!p) p = await DoorProgress.create({ user: userId });
  if (p.lastAt && !p.pending && p.opened < 100) {
    const missed = Math.floor((Date.now() - new Date(p.lastAt).getTime()) / DAY);
    if (missed > 0) {
      p.opened = Math.max(0, p.opened - missed * PENALTY);
      p.lastAt = new Date(new Date(p.lastAt).getTime() + missed * DAY);
      await p.save();
    }
  }
  return p;
}
router.get('/progress', protect, wrap(async (req, res) => {
  const p = await getProgress(req.user._id);
  res.json(serialize(p));
}));
router.post('/open', protect, rateLimit({ name: 'blue-tick-open', max: 30, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }), wrap(async (req, res) => {
  const p = await getProgress(req.user._id);
  if (p.pending) return res.status(409).json({ message: 'Finish your current task first.' });
  if (p.opened >= 100) return res.status(409).json({ message: 'All 100 doors of this challenge are complete.' });
  p.opened += 1;
  p.pending = true;
  p.lastAt = new Date();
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
  if (p.opened === 100) p.opened = 0;
  await p.save();
  res.json(serialize(p));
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
export default router;
