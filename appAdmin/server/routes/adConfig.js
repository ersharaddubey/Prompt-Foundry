import express from 'express';
import AdConfig from '../models/AdConfig.js';

const router = express.Router();

// Public: app isse padhta hai. App key app ke andar jaati hi hai, isliye secret nahi hai.
router.get('/', async (_req, res) => {
  try {
    const c = await AdConfig.findOne({ key: 'banner' }).lean();
    res.json({ provider: c?.provider || 'crossindie', appylarKey: c?.appylarKey || AdConfig.schema.path('appylarKey').defaultValue, adtogetherAppId: c?.adtogetherAppId || '' });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

export default router;
