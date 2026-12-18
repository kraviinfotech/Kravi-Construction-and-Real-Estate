import mongoose from 'mongoose';
const companySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  logoUrl: String,
  gstin: { type: String, trim: true, uppercase: true },
  pan: { type: String, trim: true, uppercase: true },
  businessType: { type: String, enum: ['Construction', 'Builder', 'Real Estate', 'Contractor', 'Project Management', 'Property Developer'], required: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  mobile: { type: String, required: true, trim: true },
  address: { type: String, required: true },
  state: { type: String, required: true },
  city: { type: String, required: true },
  pincode: { type: String, required: true },
  country: { type: String, default: 'India' },
  status: { type: String, enum: ['Active', 'Suspended', 'Inactive'], default: 'Active', index: true },
}, { timestamps: true });
companySchema.index({ name: 'text', code: 'text' });
export default mongoose.model('Company', companySchema);
