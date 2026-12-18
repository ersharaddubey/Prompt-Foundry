import mongoose from 'mongoose';

const doorProgressSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  opened: { type: Number, default: 0, min: 0, max: 100 },
  pending: { type: Boolean, default: false },
  lastAt: { type: Date, default: null },
  totalCompleted: { type: Number, default: 0, min: 0 },
  themeColor: { type: String, default: '#3978E8', maxlength: 20 },
  themeAwardedAtTotal: { type: Number, default: 0 },
  streak: { type: Number, default: 0, min: 0 },
  longestStreak: { type: Number, default: 0, min: 0 },
  lastCompleteDay: { type: String, default: null },
  softWarnedAt: { type: Date, default: null },
  milestonesClaimed: { type: [Number], default: [] },
  // Share-to-recover: days of hard penalty still recoverable by sharing.
  recoverableDays: { type: Number, default: 0, min: 0 },
  // Platforms already used for recovery today (whatsapp, instagram, other).
  shareRecoverDay: { type: String, default: null },
  shareRecoverPlatforms: { type: [String], default: [] },
  // Freeze sticks: each covers 1 hard-penalty day before doors close. Referral download grants +7.
  freezeTokens: { type: Number, default: 0, min: 0 },
  // Streak before last break (for share restore messaging).
  streakBeforeBreak: { type: Number, default: 0, min: 0 },
}, { timestamps: true });

export default mongoose.model('DoorProgress', doorProgressSchema);
