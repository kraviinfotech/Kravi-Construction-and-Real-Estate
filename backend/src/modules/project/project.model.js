import mongoose from 'mongoose';
const projectSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, uppercase: true, trim: true },
  projectType: { type: String, enum: ['Residential', 'Commercial', 'Industrial', 'Infrastructure', 'Mixed Use', 'Other'], required: true },
  description: String,
  location: String,
  address: String,
  city: String,
  state: String,
  country: { type: String, default: 'India' },
  pincode: String,
  startDate: Date,
  expectedCompletionDate: Date,
  actualCompletionDate: Date,
  estimatedBudget: mongoose.Schema.Types.Decimal128,
  projectManagerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  imageUrl: String,
  documents: [{ name: String, url: String, uploadedAt: { type: Date, default: Date.now } }],
  status: { type: String, enum: ['Planning', 'Active', 'On Hold', 'Completed', 'Cancelled', 'Archived'], default: 'Planning', index: true },
}, { timestamps: true });
projectSchema.index({ companyId: 1, code: 1 }, { unique: true });
projectSchema.index({ companyId: 1, status: 1, createdAt: -1 });
projectSchema.index({ name: 'text', code: 'text', location: 'text' });
export default mongoose.model('Project', projectSchema);
