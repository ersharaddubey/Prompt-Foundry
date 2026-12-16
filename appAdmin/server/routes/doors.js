import express from 'express';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

const DAY = 24 * 60 * 60 * 1000;
const PENALTY = 5;
const DOORS_PER_LEVEL = 100;

const THEME_PRESETS = [
  '#C9CED4', // default silver
  '#1D9BF0', // twitter blue
  '#F0645F', // coral
  '#4CC38A', // green
  '#E8B86D', // gold
  '#A78BFA', // purple
  '#F472B6', // pink
];

function applyPenalty(p, now = Date.now()) {
  if (!p.opened || p.opened >= DOORS_PER_LEVEL) return p;
  if (!p.lastAt) return p;
  const last = p.lastAt instanceof Date ? p.lastAt.getTime() : Number(p.lastAt) || 0;
  if (!last) return p;
  const missed = Math.floor((now - last) / DAY);
  if (missed < 1) return p;
  return {
    ...p,
    opened: Math.max(0, p.opened - missed * PENALTY),
    pending: false,
    lastAt: new Date(last + missed * DAY),
  };
}

function toClient(user) {
  const raw = {
    level: user.blueTickLevel || 1,
    opened: user.blueTickOpened || 0,
    pending: !!user.blueTickPending,
    lastAt: user.blueTickLastAt ? new Date(user.blueTickLastAt).getTime() : 0,
    themeColor: user.themeColor || '',
    completed: (user.blueTickOpened || 0) >= DOORS_PER_LEVEL && !user.blueTickPending,
  };
  const p = applyPenalty(raw);
  return {
    level: p.level,
    opened: p.opened,
    pending: p.pending,
    lastAt: p.lastAt,
    themeColor: p.themeColor,
    completed: p.opened >= DOORS_PER_LEVEL && !p.pending,
    canChangeTheme: (user.blueTickLevel || 1) > 1 || p.opened >= DOORS_PER_LEVEL,
    themes: THEME_PRESETS,
  };
}

async function saveProgress(user, next) {
  user.blueTickLevel = next.level;
  user.blueTickOpened = next.opened;
  user.blueTickPending = next.pending;
  user.blueTickLastAt = next.lastAt ? new Date(next.lastAt) : null;
  if (next.themeColor !== undefined) user.themeColor = next.themeColor || '';
  await user.save();
  return toClient(user);
}

// GET /api/doors/progress — current challenge state (and apply 24h penalty)
router.get('/progress', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const client = toClient(user);
    // Persist penalty if it changed anything
    if (
      client.opened !== (user.blueTickOpened || 0) ||
      client.pending !== !!user.blueTickPending
    ) {
      await saveProgress(user, {
        level: client.level,
        opened: client.opened,
        pending: client.pending,
        lastAt: client.lastAt,
        themeColor: client.themeColor,
      });
    }
    res.json(client);
  } catch (e) {
    console.error('doors progress:', e.message);
    res.status(500).json({ message: 'Could not load challenge progress' });
  }
});

// POST /api/doors/open — open the next door (requires ad on client)
router.post('/open', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    let p = toClient(user);
    if (p.pending) {
      return res.status(400).json({ message: 'Pehle pichhla task poora karein. Finish the current task first.' });
    }
    if (p.opened >= DOORS_PER_LEVEL) {
      // Already finished this level; client should advance level first
      return res.status(400).json({ message: 'Level complete. Start the next challenge.' });
    }
    const opened = Math.min(DOORS_PER_LEVEL, p.opened + 1);
    const next = await saveProgress(user, {
      level: p.level,
      opened,
      pending: true,
      lastAt: Date.now(),
      themeColor: p.themeColor,
    });
    res.json(next);
  } catch (e) {
    console.error('doors open:', e.message);
    res.status(500).json({ message: 'Could not open door' });
  }
});

// POST /api/doors/complete { day } — finish the pending door task
router.post('/complete', protect, async (req, res) => {
  try {
    const day = Number(req.body?.day);
    if (!Number.isFinite(day) || day < 1 || day > DOORS_PER_LEVEL) {
      return res.status(400).json({ message: 'Invalid door day' });
    }
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    let p = toClient(user);
    if (!p.pending || p.opened !== day) {
      return res.status(400).json({ message: 'This door is not waiting to be finished.' });
    }
    const finishedLevel = day === DOORS_PER_LEVEL;
    let level = p.level;
    let opened = day;
    let pending = false;
    if (finishedLevel) {
      // Level complete: advance to next challenge, reset doors for level N+1
      level = p.level + 1;
      opened = 0;
      pending = false;
    }
    const next = await saveProgress(user, {
      level,
      opened,
      pending,
      lastAt: Date.now(),
      themeColor: p.themeColor,
    });
    res.json({
      ...next,
      justCompletedLevel: finishedLevel,
      previousLevel: finishedLevel ? p.level : null,
    });
  } catch (e) {
    console.error('doors complete:', e.message);
    res.status(500).json({ message: 'Could not complete door' });
  }
});

// POST /api/doors/theme { color } — change theme after unlocking (every 100)
router.post('/theme', protect, async (req, res) => {
  try {
    const color = String(req.body?.color || '').trim();
    if (!THEME_PRESETS.includes(color) && color !== '') {
      return res.status(400).json({ message: 'Pick one of the allowed theme colours.' });
    }
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const p = toClient(user);
    if (!p.canChangeTheme) {
      return res.status(403).json({ message: 'Complete 100 doors first to unlock theme colours.' });
    }
    user.themeColor = color;
    await user.save();
    res.json(toClient(user));
  } catch (e) {
    console.error('doors theme:', e.message);
    res.status(500).json({ message: 'Could not update theme' });
  }
});

// POST /api/doors/sync — one-time migrate from device progress (optional body)
router.post('/sync', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const body = req.body || {};
    const deviceOpened = Math.min(DOORS_PER_LEVEL, Math.max(0, Number(body.opened) || 0));
    const deviceLevel = Math.max(1, Number(body.level) || 1);
    const devicePending = !!body.pending;
    const deviceLastAt = Number(body.lastAt) || 0;

    // Only adopt device progress if server is behind (first migrate)
    const serverOpened = user.blueTickOpened || 0;
    const serverLevel = user.blueTickLevel || 1;
    const serverScore = (serverLevel - 1) * DOORS_PER_LEVEL + serverOpened;
    const deviceScore = (deviceLevel - 1) * DOORS_PER_LEVEL + deviceOpened;

    if (deviceScore > serverScore) {
      await saveProgress(user, {
        level: deviceLevel,
        opened: deviceOpened,
        pending: devicePending,
        lastAt: deviceLastAt || Date.now(),
        themeColor: user.themeColor || '',
      });
    }
    res.json(toClient(user));
  } catch (e) {
    console.error('doors sync:', e.message);
    res.status(500).json({ message: 'Could not sync progress' });
  }
});

export default router;
