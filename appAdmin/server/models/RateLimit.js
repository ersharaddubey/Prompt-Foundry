import mongoose from 'mongoose';

// Stored in the database because serverless instances do not share memory.
const schema = new mongoose.Schema({
  _id: String,
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, expires: 0 },
});

export default mongoose.model('RateLimit', schema);
