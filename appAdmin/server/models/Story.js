import mongoose from 'mongoose';

const storySchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  imageUrl: { type: String, required: true },
  storageProvider: { type: String, enum: ['imagekit'], default: 'imagekit' },
  storageFileId: { type: String, required: true },
  storagePath: { type: String, default: '' },
  // All photos shared together in one upload share a batchId, so the owner sees one circle per upload.
  batchId: { type: String, default: '', index: true },
  caption: { type: String, maxlength: 240, default: '' },
  audience: { type: String, enum: ['public', 'selected'], required: true, index: true },
  eligibleViewerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  viewedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  likedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  reports: [{ _id: false, user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, reason: String }],
  openReports: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true, index: true },
  cleanupPending: { type: Boolean, default: false, index: true },
}, { timestamps: true });

storySchema.index({ owner: 1, createdAt: -1 });
storySchema.index({ audience: 1, expiresAt: 1 });
export default mongoose.model('Story', storySchema);
