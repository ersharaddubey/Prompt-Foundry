import mongoose from 'mongoose';

const schema = new mongoose.Schema({ mainUserId: { type: String, required: true, unique: true }, email: String }, { timestamps: true });

export default mongoose.model('PendingGameDeletion', schema);
