import mongoose from 'mongoose';

const stylePresetSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 60 },
    // Appended to the user prompt when this style is selected (for external LLMs)
    suffix: { type: String, required: true, trim: true, maxlength: 400 },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    // Optional short note for admins (e.g. "trending Mar 2026")
    note: { type: String, default: '', maxlength: 120 },
  },
  { timestamps: true }
);

stylePresetSchema.index({ isActive: 1, order: 1 });

export default mongoose.model('StylePreset', stylePresetSchema);
