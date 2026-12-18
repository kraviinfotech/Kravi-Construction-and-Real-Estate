import mongoose from 'mongoose';
const membershipSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  roleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', required: true },
  status: { type: String, enum: ['Active', 'Inactive', 'Invited'], default: 'Active', index: true },
  invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
membershipSchema.index({ companyId: 1, userId: 1 }, { unique: true });
export default mongoose.model('Membership', membershipSchema);
