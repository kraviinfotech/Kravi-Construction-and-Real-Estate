import mongoose from 'mongoose';
const roleSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  name: { type: String, required: true, trim: true },
  permissions: [{ type: String, required: true }],
  isSystem: { type: Boolean, default: false },
}, { timestamps: true });
roleSchema.index({ companyId: 1, name: 1 }, { unique: true });
export default mongoose.model('Role', roleSchema);
