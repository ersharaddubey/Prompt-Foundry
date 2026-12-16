import mongoose from 'mongoose';

const hiddenSideProgressSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index syn: true },
  level: { type: Number, default: 1, min: 1 },
  identityIndex: { type: Number, default: null, min: 0, max: 49 },
  visits: { type: [String], default: [] },
  evaluatedWeeks: { type: [String], default: [] },
}, { timestamps: true });

export default mongoose.model('HiddenSideProgress', hiddenSideProgressSchema);
