import mongoose from 'mongoose';

const memberSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, default: '' },
  joinedAt: { type: Date, default: Date.now },
  strikes: { type: Number, default: 0, min: 0 },
  isActive: { type: Boolean, default: false },
}, { _id: false });

const shareSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  platform: { type: String, default: 'other' },
  at: { type: Date, default: Date.now },
}, { _id: false });

const joinRequestSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, default: '' },
  at: { type: Date, default: Date.now },
}, { _id: false });

const doorTeamSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  members: { type: [memberSchema], default: [] },
  joinRequests: { type: [joinRequestSchema], default: [] },
  opened: { type: Number, default: 0, min: 0, max: 100 },
  pending: { type: Boolean, default: false },
  pendingBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  lastAt: { type: Date, default: null },
  totalCompleted: { type: Number, default: 0, min: 0 },
  streak: { type: Number, default: 0, min: 0 },
  longestStreak: { type: Number, default: 0, min: 0 },
  lastCompleteDay: { type: String, default: null },
  softWarnedAt: { type: Date, default: null },
  milestonesClaimed: { type: [Number], default: [] },
  recoverableDays: { type: Number, default: 0, min: 0 },
  shareRecoverDay: { type: String, default: null },
  shareRecoverBy: { type: [shareSchema], default: [] },
  freezeTokens: { type: Number, default: 0, min: 0 },
  streakBeforeBreak: { type: Number, default: 0, min: 0 },
  lastBonusDay: { type: String, default: null },
  themeColor: { type: String, default: '#3978E8', maxlength: 20 },
}, { timestamps: true });

doorTeamSchema.index({ 'members.user': 1 });

export default mongoose.model('DoorTeam', doorTeamSchema);
