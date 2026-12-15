import mongoose from 'mongoose';

const mapSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'normal' },
  enemyCount: { type: Number, default: 6, min: 3, max: 20 },
  grid: { type: [[Number]], required: true },
  isSystem: { type: Boolean, default: false },
  creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true });

export default mongoose.model('Map', mapSchema);