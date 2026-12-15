import mongoose from 'mongoose';

// One active reset code per user. Only a hash of the OTP is stored, never the OTP itself.
const schema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    otpHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true, expires: 0 }, // MongoDB removes the row after this time
  },
  { timestamps: true }
);

export default mongoose.model('PasswordReset', schema);
