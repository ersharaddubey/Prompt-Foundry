import mongoose from 'mongoose';

const storySchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  imageUrl: { type: String, required: true },
  storageProvider: { type: String, enum: ['imagekit'], default: 'imagekit' },
  storageFileId: { type: String, required: true },
  storagePath: { type: String, default: '' },
  caption: { type: String, maxlength: 240, default: '' },
  audience: { type: String, enum: ['public', 'selected'], required: true, index: true },
  eligibleViewerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  viewedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  expiresAt: { type: Date, required: true, index: true },
  cleanupPending: { type: Boolean, default: false, index: true },
}, { timestamps: true });

storySchema.index({ owner: 1, createdAt: -1 });
storySchema.index({ audience: 1, expiresAt: 1 });
export default mongoose.model('Story', storySchema);
