import mongoose from 'mongoose';

const appConfigSchema = new mongoose.Schema({
  key: { type: String, unique: true, default: 'global' },
  published: { type: mongoose.Schema.Types.Mixed, required: true },
  draft: { type: mongoose.Schema.Types.Mixed, required: true },
  history: { type: [mongoose.Schema.Types.Mixed], default: [] },
  updatedBy: { type: String, default: '' }
}, { timestamps: true });

export default mongoose.models.AppConfig || mongoose.model('AppConfig', appConfigSchema);
