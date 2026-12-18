import mongoose from 'mongoose';
const projectMembershipSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  permissions: [{ type: String }],
  status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
}, { timestamps: true });
projectMembershipSchema.index({ companyId: 1, projectId: 1, userId: 1 }, { unique: true });
export default mongoose.model('ProjectMembership', projectMembershipSchema);
