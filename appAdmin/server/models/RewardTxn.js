import mongoose from 'mongoose';

// Ek Google transaction par ek hi reward.
export default mongoose.model('RewardTxn', new mongoose.Schema({
  _id: String,
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 7 },
}));
