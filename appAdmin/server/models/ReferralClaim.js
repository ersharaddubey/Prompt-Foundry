import mongoose from 'mongoose';

// One referral reward per device, ever (kept even if the new account is deleted).
const schema = new mongoose.Schema(
  { deviceHash: { type: String, required: true, unique: true }, referrer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' } },
  { timestamps: true }
);

export default mongoose.model('ReferralClaim', schema);
