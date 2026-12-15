import mongoose from 'mongoose';

const scoreSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  map: { type: mongoose.Schema.Types.ObjectId, ref: 'Map', required: true },
  score: { type: Number, required: true },
  timeSeconds: { type: Number, default: 0 }
}, { timestamps: true });

export default mongoose.model('Score', scoreSchema);