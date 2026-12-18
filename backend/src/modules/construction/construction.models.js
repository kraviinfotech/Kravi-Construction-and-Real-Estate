import mongoose from 'mongoose';
const { Schema } = mongoose;
const refs = (ref) => ({ type: Schema.Types.ObjectId, ref, required: true });
const decimal = { type: Schema.Types.Decimal128, default: '0' };

const site = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), name: { type: String, required: true },
  code: { type: String, required: true, uppercase: true }, address: String,
  coordinates: { lat: Number, lng: Number }, siteManagerId: { type: Schema.Types.ObjectId, ref: 'User' },
  team: [{ type: Schema.Types.ObjectId, ref: 'User' }], startDate: Date,
  status: { type: String, enum: ['Active', 'On Hold', 'Completed', 'Closed'], default: 'Active' },
  description: String, documents: [{ name: String, url: String, mimeType: String }],
}, { timestamps: true });
site.index({ companyId: 1, projectId: 1, code: 1 }, { unique: true });

const dsr = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), siteId: refs('Site'), reportingDate: { type: Date, required: true },
  preparedBy: refs('User'), weather: String, workCompleted: String, workPending: String,
  labourCount: { type: Number, default: 0 }, machineryUsed: [{ name: String, hours: Number }],
  materialsReceived: [{ name: String, quantity: Number, unit: String }],
  materialsConsumed: [{ name: String, quantity: Number, unit: String }],
  issues: String, delayReasons: String, safetyObservations: String, engineerRemarks: String,
  photographs: [{ name: String, url: String, mimeType: String }],
  status: { type: String, enum: ['Draft', 'Submitted', 'Approved', 'Rejected'], default: 'Draft' },
  reviewComments: String, reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  revisions: [{ status: String, comments: String, changedBy: { type: Schema.Types.ObjectId, ref: 'User' }, changedAt: { type: Date, default: Date.now } }],
}, { timestamps: true });
dsr.index({ companyId: 1, projectId: 1, siteId: 1, reportingDate: -1 }, { unique: true });

const task = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), siteId: { type: Schema.Types.ObjectId, ref: 'Site' },
  name: { type: String, required: true }, description: String,
  assigneeId: { type: Schema.Types.ObjectId, ref: 'User' }, startDate: Date, dueDate: Date,
  priority: { type: String, enum: ['Low', 'Medium', 'High', 'Critical'], default: 'Medium' },
  dependencies: [{ type: Schema.Types.ObjectId, ref: 'Task' }], milestone: Boolean,
  status: { type: String, enum: ['Not Started', 'In Progress', 'Under Review', 'Completed', 'Delayed', 'On Hold', 'Cancelled'], default: 'Not Started' },
  progress: { type: Number, min: 0, max: 100, default: 0 }, delayReasons: String,
  comments: [{ text: String, userId: { type: Schema.Types.ObjectId, ref: 'User' }, createdAt: { type: Date, default: Date.now } }],
  attachments: [{ name: String, url: String }],
}, { timestamps: true });
task.index({ companyId: 1, projectId: 1, dueDate: 1 });

const boq = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), name: { type: String, required: true },
  code: { type: String, required: true, uppercase: true }, version: { type: Number, default: 1 },
  status: { type: String, enum: ['Draft', 'Pending Approval', 'Approved', 'Revised'], default: 'Draft' },
  items: [{ description: String, unit: String, quantity: decimal, rate: decimal, materialCost: decimal, labourCost: decimal, equipmentCost: decimal, amount: decimal }],
  totalAmount: decimal, approvedBy: { type: Schema.Types.ObjectId, ref: 'User' }, parentVersionId: { type: Schema.Types.ObjectId, ref: 'BOQ' },
  revisions: [{ version: Number, changedBy: { type: Schema.Types.ObjectId, ref: 'User' }, changedAt: { type: Date, default: Date.now }, reason: String }],
}, { timestamps: true });
boq.index({ companyId: 1, projectId: 1, code: 1, version: 1 }, { unique: true });

const material = new Schema({
  companyId: refs('Company'), name: { type: String, required: true }, code: { type: String, required: true, uppercase: true },
  category: String, unit: { type: String, required: true }, description: String,
  reorderLevel: { type: Number, default: 0 }, active: { type: Boolean, default: true },
}, { timestamps: true });
material.index({ companyId: 1, code: 1 }, { unique: true });

const warehouse = new Schema({
  companyId: refs('Company'), projectId: { type: Schema.Types.ObjectId, ref: 'Project' }, name: { type: String, required: true },
  code: { type: String, required: true, uppercase: true }, address: String, active: { type: Boolean, default: true },
}, { timestamps: true });
warehouse.index({ companyId: 1, code: 1 }, { unique: true });

const stockBalance = new Schema({
  companyId: refs('Company'), warehouseId: refs('Warehouse'), materialId: refs('Material'), quantity: { type: Number, default: 0 },
}, { timestamps: true });
stockBalance.index({ companyId: 1, warehouseId: 1, materialId: 1 }, { unique: true });

const stockTransaction = new Schema({
  companyId: refs('Company'), projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
  transactionKey: { type: String, required: true }, type: { type: String, enum: ['Receipt', 'Issue', 'Return', 'Transfer', 'Adjustment', 'Damaged', 'Consumption'], required: true },
  warehouseId: refs('Warehouse'), destinationWarehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse' },
  materialId: refs('Material'), quantity: { type: Number, required: true }, reference: String,
  performedBy: refs('User'), status: { type: String, enum: ['Posted', 'Reversed'], default: 'Posted' }, reason: String,
}, { timestamps: true });
stockTransaction.index({ companyId: 1, transactionKey: 1 }, { unique: true });
stockTransaction.index({ companyId: 1, warehouseId: 1, materialId: 1, createdAt: -1 });

const vendor = new Schema({
  companyId: refs('Company'), name: { type: String, required: true }, code: { type: String, required: true, uppercase: true },
  contactName: String, email: String, mobile: String, gstin: String, address: String,
  bankDetails: { accountName: String, accountNumber: String, ifsc: String }, bankDetailsRestricted: { type: Boolean, default: true },
  documents: [{ name: String, url: String, mimeType: String }], status: { type: String, enum: ['Active', 'Inactive', 'Blocked'], default: 'Active' },
}, { timestamps: true });
vendor.index({ companyId: 1, code: 1 }, { unique: true });

const purchaseOrder = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), vendorId: refs('Vendor'), poNumber: { type: String, required: true, uppercase: true },
  items: [{ materialId: { type: Schema.Types.ObjectId, ref: 'Material' }, description: String, quantity: decimal, rate: decimal, tax: decimal, discount: decimal, amount: decimal }],
  subtotal: decimal, taxTotal: decimal, discountTotal: decimal, total: decimal,
  expectedDelivery: Date, paymentTerms: String, status: { type: String, enum: ['Draft', 'Pending Approval', 'Approved', 'Rejected', 'Partially Received', 'Closed', 'Cancelled'], default: 'Draft' },
  approvals: [{ action: String, by: { type: Schema.Types.ObjectId, ref: 'User' }, at: { type: Date, default: Date.now }, comments: String }],
  goodsReceipts: [{ quantity: Number, receivedAt: Date, inspected: Boolean, receivedBy: { type: Schema.Types.ObjectId, ref: 'User' } }],
}, { timestamps: true });
purchaseOrder.index({ companyId: 1, poNumber: 1 }, { unique: true });

const contractor = new Schema({
  companyId: refs('Company'), name: { type: String, required: true }, code: { type: String, required: true, uppercase: true },
  contactName: String, mobile: String, email: String, gstin: String, address: String,
  documents: [{ name: String, url: String, mimeType: String }], status: { type: String, enum: ['Active', 'Inactive', 'Blocked'], default: 'Active' },
}, { timestamps: true });
contractor.index({ companyId: 1, code: 1 }, { unique: true });

const contractorBill = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), contractorId: refs('Contractor'), billNumber: { type: String, required: true },
  workOrderId: { type: Schema.Types.ObjectId }, measurementEntries: [{ description: String, quantity: decimal, rate: decimal, amount: decimal }],
  grossAmount: decimal, advance: decimal, retention: decimal, deductions: decimal, netAmount: decimal,
  status: { type: String, enum: ['Draft', 'Pending Approval', 'Approved', 'Rejected', 'Paid'], default: 'Draft' },
  approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
contractorBill.index({ companyId: 1, projectId: 1, billNumber: 1 }, { unique: true });

const labour = new Schema({
  companyId: refs('Company'), employeeCode: { type: String, required: true, uppercase: true }, name: { type: String, required: true },
  category: String, wageType: { type: String, enum: ['Daily', 'Monthly'], default: 'Daily' }, wageAmount: decimal,
  projectAssignments: [{ projectId: { type: Schema.Types.ObjectId, ref: 'Project' }, from: Date, to: Date }], active: { type: Boolean, default: true },
}, { timestamps: true });
labour.index({ companyId: 1, employeeCode: 1 }, { unique: true });

const attendance = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), labourId: refs('Labour'), date: { type: Date, required: true },
  status: { type: String, enum: ['Present', 'Absent', 'Half Day', 'Leave'], default: 'Present' },
  overtimeHours: { type: Number, default: 0 }, remarks: String, method: { type: String, enum: ['Manual', 'QR', 'GPS'], default: 'Manual' },
}, { timestamps: true });
attendance.index({ companyId: 1, projectId: 1, labourId: 1, date: 1 }, { unique: true });

const equipment = new Schema({
  companyId: refs('Company'), code: { type: String, required: true, uppercase: true }, name: { type: String, required: true },
  category: String, ownership: { type: String, enum: ['Owned', 'Rented'], default: 'Owned' }, rentalCharge: decimal,
  projectId: { type: Schema.Types.ObjectId, ref: 'Project' }, usageHours: { type: Number, default: 0 }, fuelConsumption: { type: Number, default: 0 },
  maintenanceRecords: [{ description: String, date: Date, cost: decimal }], serviceReminders: [{ dueDate: Date, description: String }],
  breakdownReports: [{ reportedAt: Date, description: String, resolved: Boolean, resolvedAt: Date }], status: { type: String, enum: ['Available', 'Assigned', 'Maintenance', 'Breakdown'], default: 'Available' },
}, { timestamps: true });
equipment.index({ companyId: 1, code: 1 }, { unique: true });

const qualityInspection = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), siteId: { type: Schema.Types.ObjectId, ref: 'Site' },
  inspectionType: { type: String, required: true }, inspectorId: refs('User'), inspectionDate: { type: Date, required: true },
  checklist: [{ item: String, result: { type: String, enum: ['Pass', 'Fail', 'N/A'] }, remarks: String }],
  result: { type: String, enum: ['Pass', 'Fail', 'Reinspection'], required: true }, remarks: String,
  attachments: [{ name: String, url: String }], defects: [{ description: String, status: { type: String, enum: ['Open', 'Rectified', 'Closed'], default: 'Open' }, rectification: String, reinspectionDate: Date }],
}, { timestamps: true });

const safetyIncident = new Schema({
  companyId: refs('Company'), projectId: refs('Project'), siteId: { type: Schema.Types.ObjectId, ref: 'Site' },
  checklist: [{ item: String, compliant: Boolean, remarks: String }], observations: String,
  incidentType: String, severity: { type: String, enum: ['Low', 'Medium', 'High', 'Critical'] }, incidentDate: Date,
  correctiveActions: [{ action: String, responsibleUserId: { type: Schema.Types.ObjectId, ref: 'User' }, status: { type: String, enum: ['Open', 'In Progress', 'Closed'], default: 'Open' }, closedAt: Date }],
  reportAttachments: [{ name: String, url: String }],
}, { timestamps: true });

export const ConstructionModels = {
  Site: mongoose.model('Site', site), DSR: mongoose.model('DailySiteReport', dsr), Task: mongoose.model('Task', task),
  BOQ: mongoose.model('BOQ', boq), Material: mongoose.model('Material', material), Warehouse: mongoose.model('Warehouse', warehouse),
  StockBalance: mongoose.model('StockBalance', stockBalance), StockTransaction: mongoose.model('StockTransaction', stockTransaction),
  Vendor: mongoose.model('Vendor', vendor), PurchaseOrder: mongoose.model('PurchaseOrder', purchaseOrder),
  Contractor: mongoose.model('Contractor', contractor), ContractorBill: mongoose.model('ContractorBill', contractorBill),
  Labour: mongoose.model('Labour', labour), Attendance: mongoose.model('Attendance', attendance),
  Equipment: mongoose.model('Equipment', equipment), QualityInspection: mongoose.model('QualityInspection', qualityInspection),
  SafetyIncident: mongoose.model('SafetyIncident', safetyIncident),
};
