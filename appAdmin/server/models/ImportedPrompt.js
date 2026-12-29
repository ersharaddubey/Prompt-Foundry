import mongoose from 'mongoose';

// WhatsApp channel se import hue prompts (review ke baad hi publish hote hain).
const importedPromptSchema = new mongoose.Schema(
  {
    promptText: { type: String, default: '' },
    promptRaw: { type: String, default: '' },
    imageUrl: { type: String, default: null },
    promptId: { type: mongoose.Schema.Types.ObjectId, ref: 'Prompt', default: null }, // main Prompt collection ka doc
    imageFileId: { type: String, default: null }, // ImageKit fileId (delete ke liye)
    postType: { type: String, default: null }, // image | text
    status: { type: String, enum: ['pending', 'published', 'rejected'], default: 'published', index: true },
    source: { type: String, default: 'whatsapp' },
    sourceChannelId: { type: String, required: true },
    sourceChannelName: { type: String, default: null },
    sourceChannelUrl: { type: String, default: null },
    sourcePostId: { type: Number, required: true },
    sourcePostUrl: { type: String, default: null },
    reactionCount: { type: Number, default: 0 },
    forwards: { type: Number, default: 0 },
    postedAt: { type: Date, default: null },
    aiCheckedAt: { type: Date, default: null },
    aiLockedAt: { type: Date, default: null },
    aiAttempts: { type: Number, default: 0 },
    aiCategory: { type: String, default: null },
    aiReason: { type: String, default: null },
  },
  { timestamps: true }
);

// Duplicate nahi banega: (channel, post) unique
importedPromptSchema.index({ sourceChannelId: 1, sourcePostId: 1 }, { unique: true });
importedPromptSchema.index({ status: 1, postedAt: -1 });

export default mongoose.model('ImportedPrompt', importedPromptSchema);
