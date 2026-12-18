import mongoose from 'mongoose';
const invitationSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  roleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', required: true },
  tokenHash: { type: String, required: true, select: false },
  invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  status: { type: String, enum: ['Pending', 'Accepted', 'Revoked', 'Expired'], default: 'Pending', index: true },
}, { timestamps: true });
invitationSchema.index({ companyId: 1, email: 1, status: 1 });
export default mongoose.model('Invitation', invitationSchema);
