import mongoose from 'mongoose';

const doorProgressSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  opened: { type: Number, default: 0, min: 0, max: 100 },
  pending: { type: Boolean, default: false },
  lastAt: { type: Date, default: null },
  totalCompleted: { type: Number, default: 0, min: 0 },
  themeColor: { type: String, default: '#3978E8', maxlength: 20 },
  themeAwardedAtTotal: { type: Number, default: 0 },
}, { timestamps: true });

export default mongoose.model('DoorProgress', doorProgressSchema);
