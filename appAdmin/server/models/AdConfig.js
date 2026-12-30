import mongoose from 'mongoose';

// Ek hi document: app me kaunsa banner network chalega.
export default mongoose.model('AdConfig', new mongoose.Schema({
  key: { type: String, unique: true, default: 'banner' },
  provider: { type: String, enum: ['crossindie', 'adtogether'], default: 'crossindie' },
  adtogetherAppId: { type: String, default: 'at_4d3270d4c968442cbdae1bf3c0c9172e' },
}, { timestamps: true }));
