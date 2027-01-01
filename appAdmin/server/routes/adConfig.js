import express from 'express';
import AdConfig from '../models/AdConfig.js';
import { AD_PROVIDERS, INTERSTITIAL_PLACES, NATIVE_PLACES, cleanPlacements, pickPlaces } from '../lib/adPlacements.js';

import { rewardSettings } from '../lib/rewardSettings.js';

const router = express.Router();

// Public: app isse padhta hai. Ye ID app ke andar jaati hi hain, isliye secret nahi hain.
router.get('/', async (_req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    const c = await AdConfig.findOne({ key: 'banner' }).lean();
    res.json({
      provider: AD_PROVIDERS.includes(c?.provider) ? c.provider : 'crossindie',
      rewardProvider: AD_PROVIDERS.includes(c?.rewardProvider) ? c.rewardProvider : 'admob',
      placements: cleanPlacements(c?.placements),
      adtogetherAppId: c?.adtogetherAppId || AdConfig.schema.path('adtogetherAppId').defaultValue,
      admobBannerId: c?.admobBannerId || '',
      admobGameBannerId: c?.admobGameBannerId || '',
      // Purane app builds ye flag padhte hain: false = live ads.
      admobTest: false,
      ...rewardSettings(c),
      appOpen: c?.appOpen === true,
      rewardedInterstitial: c?.rewardedInterstitial === true,
      rewardSsv: c?.rewardSsv === true,
      interstitialPlaces: pickPlaces(INTERSTITIAL_PLACES, c?.interstitialPlaces),
      nativePlaces: pickPlaces(NATIVE_PLACES, c?.nativePlaces),
    });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

export default router;
