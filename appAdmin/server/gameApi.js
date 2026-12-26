// Blue Tick, Daily Game and Hidden Side, mounted inside the business-game server on Render.
import express from 'express';
import mongoose from 'mongoose';
import blueTickRoutes from './routes/blueTick.js';
import dailyGameRoutes from './routes/dailyGame.js';
import hiddenSideRoutes from './routes/hiddenSide.js';

let connecting;
async function db(req, res, next) {
  try {
    connecting ||= mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
      .catch((error) => { connecting = null; throw error; });
    await connecting;
    next();
  } catch (error) {
    console.error('Games DB error:', error.message);
    res.status(503).json({ message: 'Database connection failed' });
  }
}

const router = express.Router();
router.use('/blue-tick', db, blueTickRoutes);
router.use('/daily-game', db, dailyGameRoutes);
router.use('/hidden-side', db, hiddenSideRoutes);
export default router;
