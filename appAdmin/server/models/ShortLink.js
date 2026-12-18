import mongoose from 'mongoose';

// Short code -> long URL (used by the app's Share buttons, e.g. long image links).
const shortLinkSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    urlHash: { type: String, required: true, unique: true }, // same URL always gets the same code
    url: { type: String, required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    hits: { type: Number, default: 0 },
    // Mongo deletes the row at this time, so the collection never grows forever.
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
);

export default mongoose.model('ShortLink', shortLinkSchema);
