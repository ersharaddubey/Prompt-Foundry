import mongoose from 'mongoose';

const importChannelSchema = new mongoose.Schema(
  {
    channelUrl: { type: String, required: true, unique: true, trim: true },
    label: { type: String, default: null },
    autoFetch: { type: Boolean, default: true },
    autoPublish: { type: Boolean, default: false }, // true = seedha published, false = pending (review)
    maxPosts: { type: Number, default: 100 },
    lastFetchedAt: { type: Date, default: null },
    lastResult: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

export default mongoose.model('ImportChannel', importChannelSchema);
