import mongoose from 'mongoose';

const doorProgressSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  opened: { type: Number, default: 0, min: 0, max: 100 },
  pending: { type: Boolean, default: false },
  lastAt: { type: Date, default: null },
  totalCompleted: { type: Number, default: 0, min: 0 },
  themeColor: { type: String, default: '#3978E8', maxlength: 20 },
  themeAwardedAtTotal: { type: Number, default: 0 },
  // Streak: consecutive calendar days with at least one completed door.
  streak: { type: Number, default: 0, min: 0 },
  longestStreak: { type: Number, default: 0, min: 0 },
  lastCompleteDay: { type: String, default: null }, // YYYY-MM-DD UTC
  // Soft penalty: first idle day only warns; doors close from the second missed day.
  softWarnedAt: { type: Date, default: null },
  // Milestone rewards claimed (door numbers within current cycle: 10, 25, 50, 100).
  milestonesClaimed: { type: [Number], default: [] },
}, { timestamps: true });

export default mongoose.model('DoorProgress', doorProgressSchema);
