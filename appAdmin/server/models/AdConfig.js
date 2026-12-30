import mongoose from 'mongoose';

// Ek hi document: app me kaunsa banner network chalega.
export default mongoose.model('AdConfig', new mongoose.Schema({
  key: { type: String, unique: true, default: 'banner' },
  provider: { type: String, enum: ['crossindie', 'adtogether'], default: 'crossindie' },
  adtogetherAppId: { type: String, default: '' },
}, { timestamps: true }));
