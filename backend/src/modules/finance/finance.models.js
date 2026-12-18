import mongoose from 'mongoose';
const { Schema } = mongoose;
const tenant = (ref) => ({ type: Schema.Types.ObjectId, ref, required: true });
const money = { type: Schema.Types.Decimal128, default: '0' };

const accountSchema = new Schema({
  companyId: tenant('Company'), code: { type: String, required: true, uppercase: true, trim: true },
  name: { type: String, required: true, trim: true }, category: { type: String, enum: ['Assets','Liabilities','Equity','Income','Expenses'], required: true },
  accountGroup: String, parentId: { type: Schema.Types.ObjectId, ref: 'Account' },
  openingBalance: money, active: { type: Boolean, default: true },
}, { timestamps: true });
accountSchema.index({ companyId: 1, code: 1 }, { unique: true });
accountSchema.index({ companyId: 1, category: 1, name: 1 });

const journalSchema = new Schema({
  companyId: tenant('Company'), projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
  entryNumber: { type: String, required: true, uppercase: true }, entryDate: { type: Date, required: true },
  referenceNumber: String, narration: String, status: { type: String, enum: ['Draft','Submitted','Approved','Posted','Reversed'], default: 'Draft' },
  lines: [{ accountId: tenant('Account'), description: String, debit: money, credit: money, partyType: String, partyId: Schema.Types.ObjectId }],
  supportingDocuments: [{ documentId: Schema.Types.ObjectId, name: String, url: String }],
  submittedBy: { type: Schema.Types.ObjectId, ref: 'User' }, approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  postedBy: { type: Schema.Types.ObjectId, ref: 'User' }, postedAt: Date,
  reversalOfId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' }, isReversal: { type: Boolean, default: false },
  idempotencyKey: { type: String, required: true },
  approvals: [{ action: String, by: { type: Schema.Types.ObjectId, ref: 'User' }, at: { type: Date, default: Date.now }, comments: String }],
}, { timestamps: true });
journalSchema.index({ companyId: 1, entryNumber: 1 }, { unique: true });
journalSchema.index({ companyId: 1, idempotencyKey: 1 }, { unique: true });
journalSchema.index({ companyId: 1, projectId: 1, entryDate: -1 });

const invoiceSchema = new Schema({
  companyId: tenant('Company'), projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
  customerId: tenant('Customer'), invoiceNumber: { type: String, required: true, uppercase: true },
  invoiceDate: { type: Date, required: true }, dueDate: { type: Date, required: true }, paymentTerms: String,
  lines: [{ description: String, hsnSac: String, quantity: money, rate: money, taxableValue: money, gstRate: money, cgst: money, sgst: money, igst: money, amount: money }],
  subtotal: money, discount: money, taxTotal: money, grandTotal: money, outstandingAmount: money,
  status: { type: String, enum: ['Draft','Issued','Partially Paid','Paid','Overdue','Cancelled'], default: 'Draft' },
  idempotencyKey: { type: String, required: true },
  postedJournalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
  receivableAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
  incomeAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
  submittedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
invoiceSchema.index({ companyId: 1, customerId: 1, invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ companyId: 1, status: 1, dueDate: 1 });

const vendorBillSchema = new Schema({
  companyId: tenant('Company'), projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
  vendorId: tenant('Vendor'), purchaseOrderId: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder' },
  billNumber: { type: String, required: true, uppercase: true }, billDate: { type: Date, required: true }, dueDate: Date,
  lines: [{ description: String, hsnSac: String, quantity: money, rate: money, taxableValue: money, gstRate: money, cgst: money, sgst: money, igst: money, amount: money }],
  subtotal: money, discount: money, taxTotal: money, grandTotal: money, outstandingAmount: money,
  status: { type: String, enum: ['Draft','Submitted','Approved','Partially Paid','Paid','Overdue','Cancelled'], default: 'Draft' },
  idempotencyKey: { type: String, required: true }, postedJournalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
  payableAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
  purchaseAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
  submittedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
vendorBillSchema.index({ companyId: 1, vendorId: 1, billNumber: 1 }, { unique: true });
vendorBillSchema.index({ companyId: 1, idempotencyKey: 1 }, { unique: true });

const paymentSchema = new Schema({
  companyId: tenant('Company'), projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
  direction: { type: String, enum: ['Incoming','Outgoing'], required: true }, partyType: { type: String, enum: ['Customer','Vendor','Contractor','Other'], required: true },
  partyId: { type: Schema.Types.ObjectId }, amount: { type: Schema.Types.Decimal128, required: true },
  method: { type: String, enum: ['Cash','Bank Transfer','UPI','Cheque','Other'], required: true }, reference: { type: String, required: true },
  paymentDate: { type: Date, required: true }, status: { type: String, enum: ['Pending','Approved','Confirmed','Rejected','Refunded'], default: 'Pending' },
  allocations: [{ documentType: { type: String, enum: ['Invoice','VendorBill','ContractorBill','Booking'] }, documentId: Schema.Types.ObjectId, amount: money }],
  bankAccountId: Schema.Types.ObjectId, approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  receiptVoucherNumber: String, idempotencyKey: { type: String, required: true },
  postedJournalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
  paymentAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
  receivableOrPayableAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
}, { timestamps: true });
paymentSchema.index({ companyId: 1, reference: 1 }, { unique: true });
paymentSchema.index({ companyId: 1, idempotencyKey: 1 }, { unique: true });
paymentSchema.index({ companyId: 1, status: 1, paymentDate: -1 });

const expenseSchema = new Schema({
  companyId: tenant('Company'), projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
  category: { type: String, required: true }, expenseDate: { type: Date, required: true }, amount: { type: Schema.Types.Decimal128, required: true },
  taxAmount: money, paymentMethod: { type: String, enum: ['Cash','Bank Transfer','UPI','Cheque','Other'], required: true },
  vendorOrPayee: String, department: String, description: String,
  supportingDocuments: [{ name: String, url: String, mimeType: String }],
  status: { type: String, enum: ['Draft','Submitted','Approved','Rejected','Paid'], default: 'Draft' },
  recurring: { type: Boolean, default: false }, submittedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  approvedBy: { type: Schema.Types.ObjectId, ref: 'User' }, rejectionReason: String,
  settlementId: Schema.Types.ObjectId, idempotencyKey: { type: String, required: true },
  expenseAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
  paymentAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
}, { timestamps: true });
expenseSchema.index({ companyId: 1, idempotencyKey: 1 }, { unique: true });
expenseSchema.index({ companyId: 1, projectId: 1, expenseDate: -1 });

const budgetSchema = new Schema({
  companyId: tenant('Company'), projectId: tenant('Project'), name: { type: String, required: true },
  version: { type: Number, default: 1 }, status: { type: String, enum: ['Draft','Submitted','Approved','Revised','Rejected'], default: 'Draft' },
  categories: [{ category: { type: String, enum: ['Labour','Material','Equipment','Contractor','Operational','Contingency','Other'], required: true }, approvedAmount: money, revisionAmount: money }],
  totalBudget: money, approvedBy: { type: Schema.Types.ObjectId, ref: 'User' }, parentVersionId: { type: Schema.Types.ObjectId, ref: 'ProjectBudget' },
  revisions: [{ version: Number, changedBy: { type: Schema.Types.ObjectId, ref: 'User' }, reason: String, changedAt: { type: Date, default: Date.now } }],
  idempotencyKey: { type: String, required: true },
  submittedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
budgetSchema.index({ companyId: 1, projectId: 1, version: 1 }, { unique: true });

const approvalSchema = new Schema({
  companyId: tenant('Company'), entityType: { type: String, required: true }, entityId: { type: Schema.Types.ObjectId, required: true },
  documentNumber: String, currentStep: { type: Number, default: 1 }, status: { type: String, enum: ['Pending','Approved','Rejected','Escalated','Resubmitted'], default: 'Pending' },
  requestedBy: tenant('User'), requestedAt: { type: Date, default: Date.now },
  steps: [{ step: Number, approverType: { type: String, enum: ['Role','User'], required: true }, approverId: Schema.Types.ObjectId, approverRole: String, limitAmount: money, status: { type: String, enum: ['Pending','Approved','Rejected','Escalated'], default: 'Pending' }, actedBy: { type: Schema.Types.ObjectId, ref: 'User' }, comments: String, actedAt: Date }],
  history: [{ action: String, by: Schema.Types.ObjectId, at: { type: Date, default: Date.now }, comments: String }],
}, { timestamps: true });
approvalSchema.index({ companyId: 1, entityType: 1, entityId: 1 });

const documentSchema = new Schema({
  companyId: tenant('Company'), projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
  name: { type: String, required: true }, category: { type: String, required: true }, description: String,
  blobName: { type: String, required: true, select: false }, mimeType: String, size: Number,
  status: { type: String, enum: ['Active','Archived','Expired'], default: 'Active' }, expiryDate: Date,
  links: [{ entityType: String, entityId: Schema.Types.ObjectId }],
  versions: [{ blobName: String, uploadedBy: { type: Schema.Types.ObjectId, ref: 'User' }, uploadedAt: { type: Date, default: Date.now }, mimeType: String, size: Number }],
  permissions: [{ roleId: { type: Schema.Types.ObjectId, ref: 'Role' }, userId: { type: Schema.Types.ObjectId, ref: 'User' } }],
}, { timestamps: true });
documentSchema.index({ companyId: 1, projectId: 1, category: 1, createdAt: -1 });
documentSchema.index({ companyId: 1, name: 'text', category: 'text', description: 'text' });

export const FinanceModels = {
  Account: mongoose.model('Account', accountSchema),
  JournalEntry: mongoose.model('JournalEntry', journalSchema),
  Invoice: mongoose.model('Invoice', invoiceSchema),
  VendorBill: mongoose.model('VendorBill', vendorBillSchema),
  Payment: mongoose.model('Payment', paymentSchema),
  Expense: mongoose.model('Expense', expenseSchema),
  ProjectBudget: mongoose.model('ProjectBudget', budgetSchema),
  Approval: mongoose.model('Approval', approvalSchema),
  Document: mongoose.model('Document', documentSchema),
};
