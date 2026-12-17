import mongoose from 'mongoose';

const generatedImageSchema = new mongoose.Schema(
  {
    promptHash: {
      type: String,
      required: true,
      index: true,
    },
    promptText: {
      type: String,
      required: true,
    },
    imageUrl: {
      type: String,
      required: true, // ImageKit CDN URL
    },
    cloudinaryPublicId: {
      type: String,
    },
    storageProvider: { type: String, default: 'imagekit' },
    storagePath: { type: String, default: '' },
    model: {
      type: String,
      default: 'flux',
    },
    ratio: {
      type: String,
      default: '3:4',
    },
    sourceImageUrl: {
      type: String, // if user uploaded a reference image
      default: null,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    // Catalog prompt this generation was inspired from (home gallery face rotation)
    sourcePromptId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Prompt',
      default: null,
      index: true,
    },
    isCached: {
      type: Boolean,
      default: true,
    },
    // Personal gallery copy can expire after becoming a public prompt face
    expiresAt: {
      type: Date,
      default: null,
      index: true,
    },
  },
  { timestamps: true }
);

// Compound index for fast cache lookup
generatedImageSchema.index({ promptHash: 1, model: 1, ratio: 1 });

export default mongoose.model('GeneratedImage', generatedImageSchema);
