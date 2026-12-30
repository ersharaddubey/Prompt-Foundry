import mongoose from 'mongoose';

// Ek hi document: app me kaunsa banner network chalega.
export default mongoose.model('AdConfig', new mongoose.Schema({
  key: { type: String, unique: true, default: 'banner' },
  provider: { type: String, enum: ['crossindie', 'adtogether', 'appylar'], default: 'crossindie' },
  appylarKey: { type: String, default: 'app_live_3JUkG9m8d8wz4l6TWTTUOsXbvZFDBfgQt2Z68MsI' },
  adtogetherAppId: { type: String, default: '' },
}, { timestamps: true }));
