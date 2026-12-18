import mongoose from 'mongoose';

const dailyGameSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  startedKey: { type: String, default: '' },
  startedAt: { type: Date, default: null },
  lastPlayedKey: { type: String, default: '' },
  streak: { type: Number, default: 0, min: 0 },
  bestStreak: { type: Number, default: 0, min: 0 },
  totalPoints: { type: Number, default: 0, min: 0, index: true },
  gamesPlayed: { type: Number, default: 0, min: 0 },
  perfectDays: { type: Number, default: 0, min: 0 },
  freezes: { type: Number, default: 0, min: 0, max: 2 },
  freezesUsed: { type: Number, default: 0, min: 0 },
  todayKey: { type: String, default: '', index: true },
  todayScore: { type: Number, default: 0 },
  todayCorrect: { type: Number, default: 0 },
  todayMs: { type: Number, default: 0 },
}, { timestamps: true });

export default mongoose.model('DailyGame', dailyGameSchema);
