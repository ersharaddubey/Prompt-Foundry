import express from 'express';
import { cronOrAdmin } from '../middleware/adminOnly.js';
import { runSeedCycle } from '../lib/seedCommunity.js';

// Mounted on /api/cron. Vercel Cron hits this daily (see vercel.json); an admin can also trigger it by hand.
export const seedCronRouter = express.Router();

seedCronRouter.get('/seed-community', cronOrAdmin, async (_req, res) => {
  try {
    res.json({ ok: true, ...(await runSeedCycle()) });
  } catch (error) {
    console.error('Community seed failed:', error.message);
    res.status(500).json({ message: error.message || 'Community seeding failed.' });
  }
});

export default seedCronRouter;
