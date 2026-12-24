import mongoose from "mongoose";

const schema = new mongoose.Schema({ reporter: String, messageId: String, roomId: String, userId: String, username: String, message: String }, { timestamps: true });
schema.index({ reporter: 1, messageId: 1 }, { unique: true });

export default mongoose.model("ChatReport", schema);
