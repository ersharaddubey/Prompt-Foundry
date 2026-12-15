import mongoose from 'mongoose';

// One-way follow: `follower` follows `following`. No approval step.
const schema = new mongoose.Schema(
  {
    follower: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    following: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true }
);

// A person can follow another person only once.
schema.index({ follower: 1, following: 1 }, { unique: true });

export default mongoose.model('Follow', schema);
