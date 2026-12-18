import mongoose from 'mongoose';
const { Schema } = mongoose;
const refs = (ref) => ({ type: Schema.Types.ObjectId, ref, required: true });
const decimal = { type: Schema.Types.Decimal128, default: '0' };

const lead = new Schema({
  companyId: refs('Company'), projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
  name: { type: String, required: true }, mobile: { type: String, required: true }, email: String,
  source: { type: String, enum: ['Website','WhatsApp','Social Media','Walk-in','Referral','Channel Partner','Advertisement','Other'], required: true },
  interestedPropertyType: String, budget: decimal, assignedSalespersonId: { type: Schema.Types.ObjectId, ref: 'User' },
  status: { type: String, enum: ['New','Contacted','Qualified','Site Visit','Negotiation','Booked','Lost','On Hold'], default: 'New' },
  nextFollowUpAt: Date, remarks: String, lostReason: String,
  activities: [{ type: { type: String, enum: ['Call','Meeting','Site Visit','Follow-up','Note'] }, notes: String, by: { type: Schema.Types.ObjectId, ref: 'User' }, at: { type: Date, default: Date.now } }],
}, { timestamps: true });
lead.index({ companyId: 1, mobile: 1 });
lead.index({ companyId: 1, email: 1 });

const channelPartner = new Schema({
  companyId: refs('Company'), name: { type: String, required: true }, code: { type: String, required: true, uppercase: true },
  contactName: String, mobile: String, email: String, address: String,
  commissionTerms: { type: Schema.Types.Mixed, default: {} }, permittedProjectIds: [{ type: Schema.Types.ObjectId, ref: 'Project' }],
  status: { type: String, enum: ['Active','Inactive','Blocked'], default: 'Active' },
}, { timestamps: true });
channelPartner.index({ companyId: 1, code: 1 }, { unique: true });

const building = new Schema({ companyId: refs('Company'), projectId: refs('Project'), name: { type: String, required: true }, code: { type: String, required: true, uppercase: true }, description: String }, { timestamps: true });
building.index({ companyId: 1, projectId: 1, code: 1 }, { unique: true });
const wing = new Schema({ companyId: refs('Company'), projectId: refs('Project'), buildingId: refs('Building'), name: { type: String, required: true }, code: { type: String, required: true, uppercase: true } }, { timestamps: true });
wing.index({ companyId: 1, buildingId: 1, code: 1 }, { unique: true });
const floor = new Schema({ companyId: refs('Company'), projectId: refs('Project'), buildingId: refs('Building'), wingId: refs('Wing'), name: { type: String, required: true }, number: { type: Number, required: true } }, { timestamps: true });
floor.index({ companyId: 1, buildingId: 1, wingId: 1, number: 1 }, { unique: true });

const unit = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), buildingId: refs('Building'), wingId: refs('Wing'), floorId: refs('Floor'),
  unitNumber: { type: String, required: true, uppercase: true }, propertyType: { type: String, enum: ['Flat','Shop','Office','Plot','Villa','Other'], required: true },
  carpetArea: decimal, builtUpArea: decimal, saleableArea: decimal, balconyArea: decimal,
  bedrooms: Number, bathrooms: Number, facing: String, parking: String, basePrice: decimal, currentPrice: decimal,
  availabilityStatus: { type: String, enum: ['Available','Reserved','Booked','Agreement Pending','Sold','Cancelled'], default: 'Available' },
  reservedBy: { type: Schema.Types.ObjectId, ref: 'User' }, reservationExpiresAt: Date,
  description: String, attachments: [{ name: String, url: String, mimeType: String }],
  priceHistory: [{ price: decimal, changedBy: { type: Schema.Types.ObjectId, ref: 'User' }, changedAt: { type: Date, default: Date.now } }],
}, { timestamps: true });
unit.index({ companyId: 1, projectId: 1, buildingId: 1, wingId: 1, floorId: 1, unitNumber: 1 }, { unique: true });
unit.index({ companyId: 1, projectId: 1, availabilityStatus: 1 });

const customer = new Schema({
  companyId: refs('Company'), name: { type: String, required: true }, mobile: { type: String, required: true }, email: String,
  address: String, city: String, state: String, country: { type: String, default: 'India' },
  customerType: { type: String, enum: ['Individual','Company','NRI'], default: 'Individual' },
  kycDocuments: [{ name: String, url: String, mimeType: String, restricted: { type: Boolean, default: true } }],
  communicationPreferences: { type: Schema.Types.Mixed, default: {} },
}, { timestamps: true });
customer.index({ companyId: 1, mobile: 1 });

const booking = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), unitId: refs('Unit'), customerId: refs('Customer'),
  bookingNumber: { type: String, required: true, uppercase: true }, bookingDate: { type: Date, default: Date.now },
  basePrice: decimal, discount: decimal, finalPrice: decimal, bookingAmount: decimal, paymentReference: String,
  salespersonId: { type: Schema.Types.ObjectId, ref: 'User' }, notes: String,
  status: { type: String, enum: ['Draft','Pending Approval','Confirmed','Agreement Pending','Cancelled'], default: 'Draft' },
  approvals: [{ action: String, by: { type: Schema.Types.ObjectId, ref: 'User' }, at: { type: Date, default: Date.now }, comments: String }],
  receipt: { number: String, url: String },
}, { timestamps: true });
booking.index({ companyId: 1, bookingNumber: 1 }, { unique: true });
booking.index({ companyId: 1, projectId: 1, unitId: 1, status: 1 });

const agreement = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), bookingId: refs('Booking'), customerId: refs('Customer'), unitId: refs('Unit'),
  agreementNumber: { type: String, required: true, uppercase: true }, agreementDate: Date,
  registrationStatus: { type: String, enum: ['Not Initiated','Pending','Registered','Rejected'], default: 'Not Initiated' },
  registrationDate: Date, documentUrl: String, status: { type: String, enum: ['Draft','Pending Signature','Executed','Cancelled'], default: 'Draft' }, remarks: String,
}, { timestamps: true });
agreement.index({ companyId: 1, agreementNumber: 1 }, { unique: true });

const paymentSchedule = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), bookingId: refs('Booking'),
  name: { type: String, required: true }, percentage: decimal, amount: decimal, dueDate: { type: Date, required: true },
  receivedAmount: { type: Schema.Types.Decimal128, default: '0' }, outstandingAmount: decimal,
  status: { type: String, enum: ['Scheduled','Partially Paid','Paid','Overdue','Cancelled'], default: 'Scheduled' },
  lateFeeConfiguration: { type: Schema.Types.Mixed, default: {} },
}, { timestamps: true });
paymentSchedule.index({ companyId: 1, bookingId: 1, dueDate: 1 });

const collection = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), bookingId: refs('Booking'), customerId: refs('Customer'),
  scheduleId: { type: Schema.Types.ObjectId, ref: 'PaymentSchedule' }, amount: { type: Schema.Types.Decimal128, required: true },
  paymentReference: { type: String, required: true }, paymentDate: { type: Date, default: Date.now },
  status: { type: String, enum: ['Pending Confirmation','Confirmed','Rejected','Refunded'], default: 'Pending Confirmation' },
  confirmedBy: { type: Schema.Types.ObjectId, ref: 'User' }, receiptNumber: String, receiptUrl: String,
}, { timestamps: true });
collection.index({ companyId: 1, paymentReference: 1 }, { unique: true });

const cancellation = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), bookingId: refs('Booking'), unitId: refs('Unit'),
  reason: { type: String, required: true }, refundAmount: decimal, refundStatus: { type: String, enum: ['Not Applicable','Pending','Approved','Paid','Rejected'], default: 'Pending' },
  status: { type: String, enum: ['Requested','Approved','Rejected','Completed'], default: 'Requested' },
  requestedBy: refs('User'), approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
cancellation.index({ companyId: 1, bookingId: 1 }, { unique: true });

export const RealEstateModels = {
  Lead: mongoose.model('Lead', lead), ChannelPartner: mongoose.model('ChannelPartner', channelPartner),
  Building: mongoose.model('Building', building), Wing: mongoose.model('Wing', wing), Floor: mongoose.model('Floor', floor),
  Unit: mongoose.model('Unit', unit), Customer: mongoose.model('Customer', customer), Booking: mongoose.model('Booking', booking),
  Agreement: mongoose.model('Agreement', agreement), PaymentSchedule: mongoose.model('PaymentSchedule', paymentSchedule),
  Collection: mongoose.model('Collection', collection), Cancellation: mongoose.model('Cancellation', cancellation),
};
