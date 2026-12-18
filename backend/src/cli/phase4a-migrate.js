import 'dotenv/config';
import fs from 'fs';
import mongoose from 'mongoose';
import { FinanceModels } from '../modules/finance/finance.models.js';
import { RealEstateModels } from '../modules/real-estate/real-estate.models.js';
import { ConstructionModels } from '../modules/construction/construction.models.js';

const apply = process.argv.includes('--apply');
const reportPath = process.env.MIGRATION_REPORT_PATH || './phase4a-migration-report.json';

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is required');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI);

const report = {
  startedAt: new Date().toISOString(),
  mode: apply ? 'apply' : 'dry-run',
  changed: [],
  requiresManualReview: [],
};

const payments = await FinanceModels.Payment.find({}).lean();
for (const payment of payments) {
  let partyType = payment.partyType;
  if (!partyType || partyType === 'Other') {
    if (!payment.partyId) {
      report.requiresManualReview.push({ collection: 'payments', id: payment._id, reason: 'Missing partyId' });
      continue;
    }
    const [customer, vendor, contractor] = await Promise.all([
      RealEstateModels.Customer.findOne({ _id: payment.partyId, companyId: payment.companyId }).select('_id').lean(),
      ConstructionModels.Vendor.findOne({ _id: payment.partyId, companyId: payment.companyId }).select('_id').lean(),
      ConstructionModels.Contractor.findOne({ _id: payment.partyId, companyId: payment.companyId }).select('_id').lean(),
    ]);
    const matches = [customer && 'Customer', vendor && 'Vendor', contractor && 'Contractor'].filter(Boolean);
    if (matches.length === 1) {
      partyType = matches[0];
      if (apply) {
        await FinanceModels.Payment.updateOne({ _id: payment._id, $or: [{ partyType: 'Other' }, { partyType: { $exists: false } }] }, { $set: { partyType } });
        report.changed.push({ collection: 'payments', id: payment._id, field: 'partyType', value: partyType });
      }
    } else {
      report.requiresManualReview.push({
        collection: 'payments',
        id: payment._id,
        reason: matches.length > 1 ? 'Ambiguous typed party reference' : 'PartyId does not resolve in the active company',
      });
    }
  }
}

const reversals = await FinanceModels.JournalEntry.find({ reversalOfId: { $ne: null }, status: { $ne: 'Posted' } }).lean();
for (const reversal of reversals) {
  if (apply) {
    await FinanceModels.JournalEntry.updateOne(
      { _id: reversal._id, reversalOfId: { $ne: null }, status: { $ne: 'Posted' } },
      { $set: { status: 'Posted', isReversal: true, postedAt: reversal.postedAt || reversal.createdAt || new Date() } });
  }
  report.changed.push({ collection: 'journalentries', id: reversal._id, field: 'reversal status', value: 'Posted', applied: apply });
}

const invoices = await FinanceModels.Invoice.find({
  $or: [
    { receivableAccountId: { $exists: false } },
    { incomeAccountId: { $exists: false } },
  ],
}).lean();
for (const invoice of invoices) {
  report.requiresManualReview.push({ collection: 'invoices', id: invoice._id, reason: 'Missing receivableAccountId or incomeAccountId' });
}

const bills = await FinanceModels.VendorBill.find({
  $or: [
    { payableAccountId: { $exists: false } },
    { purchaseAccountId: { $exists: false } },
  ],
}).lean();
for (const bill of bills) {
  report.requiresManualReview.push({ collection: 'vendorbills', id: bill._id, reason: 'Missing payableAccountId or purchaseAccountId' });
}

const paymentsWithoutAccounts = await FinanceModels.Payment.find({
  $or: [
    { paymentAccountId: { $exists: false } },
    { receivableOrPayableAccountId: { $exists: false } },
  ],
}).lean();
for (const payment of paymentsWithoutAccounts) {
  report.requiresManualReview.push({ collection: 'payments', id: payment._id, reason: 'Missing payment or receivable/payable account mapping' });
}

const approvals = await FinanceModels.Approval.find({}).lean();
for (const approval of approvals) {
  let entity = null;
  switch (approval.entityType) {
    case 'Invoice': entity = await FinanceModels.Invoice.findOne({ _id: approval.entityId, companyId: approval.companyId }).select('_id projectId').lean(); break;
    case 'VendorBill': entity = await FinanceModels.VendorBill.findOne({ _id: approval.entityId, companyId: approval.companyId }).select('_id projectId').lean(); break;
    case 'Payment': entity = await FinanceModels.Payment.findOne({ _id: approval.entityId, companyId: approval.companyId }).select('_id projectId').lean(); break;
    case 'Expense': entity = await FinanceModels.Expense.findOne({ _id: approval.entityId, companyId: approval.companyId }).select('_id projectId').lean(); break;
    case 'ProjectBudget': entity = await FinanceModels.ProjectBudget.findOne({ _id: approval.entityId, companyId: approval.companyId }).select('_id projectId').lean(); break;
    case 'JournalEntry': entity = await FinanceModels.JournalEntry.findOne({ _id: approval.entityId, companyId: approval.companyId }).select('_id projectId').lean(); break;
  }
  if (!entity) report.requiresManualReview.push({ collection: 'approvals', id: approval._id, reason: 'Approval entity is missing or belongs to another company' });
}

const documents = await FinanceModels.Document.find({}).lean();
for (const document of documents) {
  if (!document.projectId && (!document.permissions || document.permissions.length === 0)) {
    report.requiresManualReview.push({ collection: 'documents', id: document._id, reason: 'Company document has no project or explicit document permissions review record' });
  }
}

fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(`Phase 4A migration ${apply ? 'applied' : 'dry-run'} complete. Report: ${reportPath}`);
await mongoose.disconnect();
