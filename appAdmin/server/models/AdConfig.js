import mongoose from 'mongoose';
import { AD_PROVIDERS } from '../lib/adPlacements.js';

// Ek hi document: app me kahan kaunsa banner network chalega.
export default mongoose.model('AdConfig', new mongoose.Schema({
  key: { type: String, unique: true, default: 'banner' },
  provider: { type: String, enum: AD_PROVIDERS, default: 'crossindie' },
  placements: { type: mongoose.Schema.Types.Mixed, default: {} },
  adtogetherAppId: { type: String, default: 'at_4d3270d4c968442cbdae1bf3c0c9172e' },
  admobBannerId: { type: String, default: '' },
  admobGameBannerId: { type: String, default: '' },
  admobTest: { type: Boolean, default: true },
  rewardedInterstitial: { type: Boolean, default: false },
  rewardSsv: { type: Boolean, default: false },
  appOpen: { type: Boolean, default: false },
  interstitialPlaces: { type: [String], default: [] },
  nativePlaces: { type: [String], default: [] },
}, { timestamps: true }));
