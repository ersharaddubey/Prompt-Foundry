import mongoose from 'mongoose';

const communityPostSchema = new mongoose.Schema({
  creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  generatedImage: { type: mongoose.Schema.Types.ObjectId, ref: 'GeneratedImage', required: true },
  imageUrl: { type: String, required: true },
  promptText: { type: String, required: true, maxlength: 2048 },
  caption: { type: String, default: '', maxlength: 240 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  saves: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  commentCount: { type: Number, default: 0 },
  remixCount: { type: Number, default: 0 },
  remixers: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], select: false }, // one remix counts once per person
  remixOf: { type: mongoose.Schema.Types.ObjectId, ref: 'CommunityPost', default: null },
  moderatedAt: Date,
  reports: {
    type: [{ user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, reason: String, createdAt: { type: Date, default: Date.now } }],
    select: false,
  },
  openReports: { type: Number, default: 0 }, // reset when an admin approves
  // Community seeding (lib/seedCommunity.js). Seed posts are visible only in `seedSection`,
  // from publishAt until expiresAt. Real user posts never set these fields.
  isSeed: { type: Boolean, default: false },
  seedSection: { type: String, enum: ['trending', 'liked', 'new', 'today', 'featured'] },
  seedBatch: { type: String }, // YYYY-MM-DD (IST) the post was planned on
  seedPrompt: { type: mongoose.Schema.Types.ObjectId, ref: 'Prompt' },
  publishAt: { type: Date },
  expiresAt: { type: Date },
}, { timestamps: true });

communityPostSchema.index({ status: 1, createdAt: -1 });
communityPostSchema.index({ creator: 1, createdAt: -1 });
communityPostSchema.index({ isSeed: 1, seedSection: 1, seedBatch: 1 });
communityPostSchema.index({ isSeed: 1, seedPrompt: 1, createdAt: -1 });

export default mongoose.model('CommunityPost', communityPostSchema);
