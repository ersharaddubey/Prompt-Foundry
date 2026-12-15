import mongoose from 'mongoose';

// Legacy friend requests. The app now uses the Follow model; only `blocked` rows are still used.
const schema = new mongoose.Schema(
  {
    from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Sorted "idA:idB" so two people can never have two records.
    pair: { type: String, required: true, unique: true },
    status: { type: String, enum: ['pending', 'accepted', 'blocked'], default: 'pending' },
  },
  { timestamps: true }
);

export default mongoose.model('FriendRequest', schema);
