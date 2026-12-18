import mongoose from 'mongoose';
const refreshTokenSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company' },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  revokedAt: Date,
  replacedByHash: { type: String, select: false },
  reuseDetectedAt: Date,
  ip: String,
  userAgent: String,
}, { timestamps: true });
export default mongoose.model('RefreshTokenSession', refreshTokenSchema);
