import mongoose from 'mongoose';

// Ek user ne aaj kaunsa reward kitni baar liya.
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  day: { type: String, required: true },
  type: { type: String, required: true },
  count: { type: Number, default: 0 },
}, { timestamps: true });
schema.index({ user: 1, day: 1, type: 1 }, { unique: true });

export default mongoose.model('RewardUse', schema);
