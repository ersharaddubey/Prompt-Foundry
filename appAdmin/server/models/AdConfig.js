import mongoose from 'mongoose';
import { AD_PROVIDERS } from '../lib/adPlacements.js';

// Ek hi document: app me kahan kaunsa banner network chalega.
export default mongoose.model('AdConfig', new mongoose.Schema({
  key: { type: String, unique: true, default: 'banner' },
  provider: { type: String, enum: AD_PROVIDERS, default: 'crossindie' },
  rewardProvider: { type: String, enum: AD_PROVIDERS, default: 'admob' },
  placements: { type: mongoose.Schema.Types.Mixed, default: {} },
  adtogetherAppId: { type: String, default: 'at_4d3270d4c968442cbdae1bf3c0c9172e' },
  admobBannerId: { type: String, default: '' },
  admobGameBannerId: { type: String, default: '' },
  rewardedInterstitial: { type: Boolean, default: false },
  rewardSsv: { type: Boolean, default: false },
  rewardLimitPoints: { type: Number, default: 10 },
  rewardLimitInterstitial: { type: Number, default: 2 },
  costAdfree: { type: Number, default: 1 },
  costFreeze: { type: Number, default: 2 },
  costTheme: { type: Number, default: 5 },
  appOpen: { type: Boolean, default: false },
  interstitialPlaces: { type: [String], default: [] },
  nativePlaces: { type: [String], default: [] },
}, { timestamps: true }));
