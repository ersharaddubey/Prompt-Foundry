import mongoose from 'mongoose';

// Admin ne sabhi users ko jo message bheje, unka record.
const broadcastSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
    recipients: { type: Number, default: 0 }, // inbox me kitno ko mila
    sentCount: { type: Number, default: 0 },  // push kitno ko gaya
    failedCount: { type: Number, default: 0 },
    error: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export default mongoose.model('Broadcast', broadcastSchema);
