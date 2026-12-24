import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  imageUrl: { type: String, required: true, maxlength: 2000 },
  reason: { type: String, enum: ['inappropriate', 'copyright', 'spam'], required: true },
}, { timestamps: true });

export default mongoose.model('AiReport', schema);
