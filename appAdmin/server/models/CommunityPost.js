import mongoose from 'mongoose';

const communityPostSchema = new mongoose.Schema({
  creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  generatedImage: { type: mongoose.Schema.Types.ObjectId, ref: 'GeneratedImage', required: true },
  imageUrl: { type: String, required: true },
  promptText: { type: String, required: true, maxlength: 2048 },
  caption: { type: String, default: '', maxlength: 240 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  moderatedAt: Date,
  reports: {
    type: [{ user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, reason: String, createdAt: { type: Date, default: Date.now } }],
    select: false,
  },
  openReports: { type: Number, default: 0 }, // reset when an admin approves
}, { timestamps: true });

communityPostSchema.index({ status: 1, createdAt: -1 });
communityPostSchema.index({ creator: 1, createdAt: -1 });

export default mongoose.model('CommunityPost', communityPostSchema);
