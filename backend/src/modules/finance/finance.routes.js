import express from 'express';
import mongoose from 'mongoose';
import { authMiddleware } from '../../shared/auth.js';
import { tenantMiddleware, requirePermission, requireProjectAccess, authorizeProject, getAuthorizedProjectIds } from '../../shared/tenant.js';
import { AppError } from '../../shared/errors.js';
import { audit } from '../../shared/audit.js';
import { FinanceModels as M } from './finance.models.js';
import { decimalValue, roundMoney, gstBreakup } from '../../shared/money.js';
import Notification from '../notification/notification.model.js';
import { RealEstateModels } from '../real-estate/real-estate.models.js';
import { ConstructionModels } from '../construction/construction.models.js';

const router = express.Router();
router.use(authMiddleware, tenantMiddleware);

async function validateProject(req) {
  if (!req.body.projectId && !req.query.projectId) return null;
  return authorizeProject(req, req.body.projectId || req.query.projectId);
}

async function postBalancedJournal(session, { companyId, projectId, entryNumber, entryDate, referenceNumber, narration, lines, userId, idempotencyKey }) {
  const debit = roundMoney(lines.reduce((sum, line) => sum + decimalValue(line.debit), 0));
  const credit = roundMoney(lines.reduce((sum, line) => sum + decimalValue(line.credit), 0));
  if (debit !== credit) throw new AppError(422, 'UNBALANCED_JOURNAL', 'Total debit must equal total credit');
  if (debit < 0 || credit < 0) throw new AppError(422, 'INVALID_JOURNAL_AMOUNT', 'Journal amounts cannot be negative');
  for (const line of lines) {
    if (decimalValue(line.debit) < 0 || decimalValue(line.credit) < 0) throw new AppError(422, 'INVALID_JOURNAL_AMOUNT', 'Journal amounts cannot be negative');
    if (decimalValue(line.debit) > 0 && decimalValue(line.credit) > 0) throw new AppError(422, 'INVALID_JOURNAL_LINE', 'A journal line cannot contain both debit and credit');
    if (!await M.Account.exists({ _id: line.accountId, companyId }).session(session)) throw new AppError(404, 'NOT_FOUND', 'Journal account not found');
  }
  if (await M.JournalEntry.exists({ companyId, idempotencyKey }).session(session)) {
    return M.JournalEntry.findOne({ companyId, idempotencyKey }).session(session);
  }
  const [entry] = await M.JournalEntry.create([{
    companyId, projectId, entryNumber, entryDate: entryDate || new Date(), referenceNumber, narration,
    lines, status: 'Posted', submittedBy: userId, approvedBy: userId, postedBy: userId, postedAt: new Date(), idempotencyKey,
  }], { session });
  return entry;
}

function paginated(Model, permission) {
  return async (req, res, next) => {
    try {
      const page = Number(req.query.page || 1), limit = Math.min(Number(req.query.limit || 20), 100);
      const filter = { companyId: req.companyId };
      if (req.query.projectId) {
        await authorizeProject(req, req.query.projectId);
        filter.projectId = req.query.projectId;
      } else if (req.user.platformRole !== 'Super Admin' && Model.schema.path('projectId')) {
        filter.projectId = { $in: await getAuthorizedProjectIds(req) };
      }
      if (req.query.status) filter.status = req.query.status;
      if (req.query.search) {
        const term = req.query.search;
        filter.$or = [{ name: { $regex: term, $options: 'i' } }, { code: { $regex: term, $options: 'i' } }, { entryNumber: { $regex: term, $options: 'i' } }, { invoiceNumber: { $regex: term, $options: 'i' } }, { billNumber: { $regex: term, $options: 'i' } }];
      }
      const [items, total] = await Promise.all([Model.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), Model.countDocuments(filter)]);
      res.json({ success: true, data: { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
    } catch (error) { next(error); }
  };
}

router.get('/accounts', requirePermission('finance.view'), paginated(M.Account));
router.post('/accounts', requirePermission('finance.manage'), async (req, res, next) => {
  try {
    const account = await M.Account.create({ ...req.body, companyId: req.companyId });
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'ACCOUNT_CREATED', entityType: 'Account', entityId: account._id });
    res.status(201).json({ success: true, data: { account } });
  } catch (error) { next(error); }
});
router.patch('/accounts/:id', requirePermission('finance.manage'), async (req, res, next) => {
  try {
    const account = await M.Account.findOneAndUpdate({ _id: req.params.id, companyId: req.companyId }, req.body, { new: true, runValidators: true });
    if (!account) throw new AppError(404, 'NOT_FOUND', 'Account not found');
    res.json({ success: true, data: { account } });
  } catch (error) { next(error); }
});
router.delete('/accounts/:id', requirePermission('finance.manage'), async (req, res, next) => {
  try {
    const inUse = await M.JournalEntry.findOne({ companyId: req.companyId, 'lines.accountId': req.params.id });
    if (inUse) throw new AppError(409, 'ACCOUNT_IN_USE', 'Account is used in posted or draft transactions');
    const account = await M.Account.findOneAndDelete({ _id: req.params.id, companyId: req.companyId });
    if (!account) throw new AppError(404, 'NOT_FOUND', 'Account not found');
    res.json({ success: true, data: { account } });
  } catch (error) { next(error); }
});
router.get('/accounts/:id/ledger', requirePermission('finance.view'), async (req, res, next) => {
  try {
    if (req.query.projectId) await authorizeProject(req, req.query.projectId);
    let authorizedProjectIds = null;
    if (!req.query.projectId && req.user.platformRole !== 'Super Admin') authorizedProjectIds = await getAuthorizedProjectIds(req);
    const account = await M.Account.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!account) throw new AppError(404, 'NOT_FOUND', 'Account not found');
    const dateFilter = {};
    if (req.query.fromDate) dateFilter.$gte = new Date(req.query.fromDate);
    if (req.query.toDate) dateFilter.$lte = new Date(req.query.toDate);
    const filter = { companyId: req.companyId, status: 'Posted', 'lines.accountId': account._id, ...(req.query.projectId && { projectId: req.query.projectId }), ...(!req.query.projectId && req.user.platformRole !== 'Super Admin' && { projectId: { $in: authorizedProjectIds } }), ...(Object.keys(dateFilter).length && { entryDate: dateFilter }) };
    const entries = await M.JournalEntry.find(filter).sort({ entryDate: 1, createdAt: 1 });
    let running = decimalValue(account.openingBalance);
    const transactions = [];
    for (const entry of entries) for (const line of entry.lines) if (line.accountId.toString() === account._id.toString()) {
      const debit = decimalValue(line.debit), credit = decimalValue(line.credit);
      running = roundMoney(running + debit - credit);
      transactions.push({ journalId: entry._id, entryNumber: entry.entryNumber, entryDate: entry.entryDate, description: line.description || entry.narration, debit, credit, runningBalance: running });
    }
    res.json({ success: true, data: { account, openingBalance: decimalValue(account.openingBalance), closingBalance: running, transactions } });
  } catch (error) { next(error); }
});

router.get('/journals', requirePermission('finance.view'), paginated(M.JournalEntry));
router.post('/journals', requirePermission('finance.manage'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const b = req.body;
    if (b.projectId) await authorizeProject(req, b.projectId);
    if (!b.entryNumber || !b.entryDate || !Array.isArray(b.lines) || b.lines.length < 2) throw new AppError(422, 'VALIDATION_ERROR', 'Entry number, date and at least two lines are required');
    const debit = roundMoney(b.lines.reduce((sum, line) => sum + decimalValue(line.debit), 0));
    const credit = roundMoney(b.lines.reduce((sum, line) => sum + decimalValue(line.credit), 0));
    if (debit !== credit) throw new AppError(422, 'UNBALANCED_JOURNAL', 'Total debit must equal total credit');
    for (const line of b.lines) {
      if (decimalValue(line.debit) < 0 || decimalValue(line.credit) < 0) throw new AppError(422, 'INVALID_JOURNAL_AMOUNT', 'Journal amounts cannot be negative');
      if (decimalValue(line.debit) > 0 && decimalValue(line.credit) > 0) throw new AppError(422, 'INVALID_JOURNAL_LINE', 'A line cannot contain both debit and credit');
      if (!await M.Account.exists({ _id: line.accountId, companyId: req.companyId }).session(session)) throw new AppError(404, 'NOT_FOUND', 'Journal account not found');
    }
    if (await M.JournalEntry.exists({ companyId: req.companyId, idempotencyKey: b.idempotencyKey || `draft-${b.entryNumber}` }).session(session)) throw new AppError(409, 'DUPLICATE_TRANSACTION', 'Duplicate journal posting');
    const [entry] = await M.JournalEntry.create([{ ...b, companyId: req.companyId, submittedBy: req.user.id, idempotencyKey: b.idempotencyKey || `draft-${b.entryNumber}`, status: 'Draft' }], { session });
    await session.commitTransaction();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'JOURNAL_CREATED', entityType: 'JournalEntry', entityId: entry._id });
    res.status(201).json({ success: true, data: { journal: entry } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});
router.post('/journals/:id/submit', requirePermission('finance.manage'), async (req, res, next) => {
  try {
    const entry = await M.JournalEntry.findOne({ _id: req.params.id, companyId: req.companyId, status: 'Draft' });
    if (!entry) throw new AppError(409, 'INVALID_JOURNAL_STATE', 'Only a draft journal can be submitted');
    if (entry.projectId) await authorizeProject(req, entry.projectId);
    const changed = await M.JournalEntry.updateOne({ _id: entry._id, companyId: req.companyId, status: 'Draft' }, { $set: { status: 'Submitted', submittedBy: req.user.id }, $push: { approvals: { action: 'Submitted', by: req.user.id, comments: req.body.comments } } });
    if (changed.modifiedCount !== 1) throw new AppError(409, 'DUPLICATE_SUBMISSION', 'Journal submission conflicted');
    res.json({ success: true, data: { journal: entry } });
  } catch (error) { next(error); }
});
router.post('/journals/:id/approve', requirePermission('finance.approve'), async (req, res, next) => {
  try {
    const entry = await M.JournalEntry.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!entry) throw new AppError(404, 'NOT_FOUND', 'Journal not found');
    if (entry.submittedBy?.toString() === req.user.id) throw new AppError(403, 'SEGREGATION_OF_DUTIES', 'Submitter cannot approve this journal');
    if (entry.status !== 'Submitted') throw new AppError(409, 'INVALID_JOURNAL_STATE', 'Journal is not awaiting approval');
    if (entry.projectId) await authorizeProject(req, entry.projectId);
    const changed = await M.JournalEntry.updateOne(
      { _id: entry._id, companyId: req.companyId, status: 'Submitted', submittedBy: { $ne: req.user.id } },
      { $set: { status: 'Approved', approvedBy: req.user.id }, $push: { approvals: { action: 'Approved', by: req.user.id, comments: req.body.comments } } });
    if (changed.modifiedCount !== 1) throw new AppError(409, 'DUPLICATE_JOURNAL_APPROVAL', 'Journal approval conflicted');
    res.json({ success: true, data: { journal: entry } });
  } catch (error) { next(error); }
});
router.post('/journals/:id/post', requirePermission('finance.post'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const entry = await M.JournalEntry.findOne({ _id: req.params.id, companyId: req.companyId }).session(session);
    if (!entry) throw new AppError(404, 'NOT_FOUND', 'Journal not found');
    if (entry.status !== 'Approved') throw new AppError(409, 'INVALID_JOURNAL_STATE', 'Only approved journals can be posted');
    if (entry.postedAt) throw new AppError(409, 'DUPLICATE_POSTING', 'Journal has already been posted');
    if (entry.projectId) await authorizeProject(req, entry.projectId);
    const debit = roundMoney(entry.lines.reduce((sum, line) => sum + decimalValue(line.debit), 0));
    const credit = roundMoney(entry.lines.reduce((sum, line) => sum + decimalValue(line.credit), 0));
    if (debit !== credit) throw new AppError(422, 'UNBALANCED_JOURNAL', 'Journal debit and credit totals must match');
    for (const line of entry.lines) {
      if (decimalValue(line.debit) < 0 || decimalValue(line.credit) < 0) throw new AppError(422, 'INVALID_JOURNAL_AMOUNT', 'Journal amounts cannot be negative');
      if (decimalValue(line.debit) > 0 && decimalValue(line.credit) > 0) throw new AppError(422, 'INVALID_JOURNAL_LINE', 'A journal line cannot contain both debit and credit');
    }
    const result = await M.JournalEntry.updateOne(
      { _id: entry._id, companyId: req.companyId, status: 'Approved', postedAt: null },
      { $set: { status: 'Posted', postedBy: req.user.id, postedAt: new Date() } },
      { session });
    if (result.modifiedCount !== 1) throw new AppError(409, 'DUPLICATE_POSTING', 'Journal posting conflicted');
    await session.commitTransaction();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'JOURNAL_POSTED', entityType: 'JournalEntry', entityId: entry._id });
    res.json({ success: true, data: { journal: entry } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});
router.post('/journals/:id/reverse', requirePermission('finance.post'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const original = await M.JournalEntry.findOne({ _id: req.params.id, companyId: req.companyId, status: 'Posted' }).session(session);
    if (!original) throw new AppError(409, 'INVALID_JOURNAL_STATE', 'Only posted journals can be reversed');
    if (original.projectId) await authorizeProject(req, original.projectId);
    if (await M.JournalEntry.exists({ companyId: req.companyId, reversalOfId: original._id }).session(session)) throw new AppError(409, 'ALREADY_REVERSED', 'Journal is already reversed');
    const reversalLines = original.lines.map((line) => ({ accountId: line.accountId, description: `Reversal: ${line.description || original.narration || ''}`, debit: line.credit, credit: line.debit, partyType: line.partyType, partyId: line.partyId }));
    const [reversal] = await M.JournalEntry.create([{ companyId: req.companyId, projectId: original.projectId, entryNumber: `${original.entryNumber}-REV-${Date.now()}`, entryDate: new Date(), referenceNumber: original.entryNumber, narration: req.body.narration || `Reversal of ${original.entryNumber}`, lines: reversalLines, status: 'Posted', reversalOfId: original._id, isReversal: true, submittedBy: req.user.id, approvedBy: req.user.id, postedBy: req.user.id, postedAt: new Date(), idempotencyKey: `reverse-${original._id}` }], { session });
    const reversed = await M.JournalEntry.updateOne(
      { _id: original._id, companyId: req.companyId, status: 'Posted' },
      { $set: { status: 'Reversed' } },
      { session });
    if (reversed.modifiedCount !== 1) throw new AppError(409, 'DUPLICATE_REVERSAL', 'Journal reversal conflicted');
    await session.commitTransaction();
    res.status(201).json({ success: true, data: { reversal } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});

router.get('/invoices', requirePermission('finance.view'), paginated(M.Invoice));
router.post('/invoices', requirePermission('finance.manage'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    await validateProject(req);
    if (!await RealEstateModels.Customer.exists({ _id: req.body.customerId, companyId: req.companyId }).session(session)) throw new AppError(404, 'NOT_FOUND', 'Customer not found in active company');
    if (!Array.isArray(req.body.lines) || req.body.lines.length === 0) throw new AppError(422, 'VALIDATION_ERROR', 'Invoice lines are required');
    const lines = (req.body.lines || []).map((line) => {
      const taxableValue = roundMoney(decimalValue(line.quantity) * decimalValue(line.rate));
      const tax = gstBreakup(taxableValue, decimalValue(line.gstRate), req.body.placeOfSupplyState, req.body.companyState);
      return { ...line, taxableValue, ...tax, amount: roundMoney(taxableValue + tax.taxTotal) };
    });
    const subtotal = roundMoney(lines.reduce((sum, line) => sum + decimalValue(line.taxableValue), 0));
    const taxTotal = roundMoney(lines.reduce((sum, line) => sum + decimalValue(line.taxTotal), 0));
    const grandTotal = roundMoney(subtotal + taxTotal - decimalValue(req.body.discount));
    const [invoice] = await M.Invoice.create([{ ...req.body, companyId: req.companyId, lines, subtotal, taxTotal, grandTotal, outstandingAmount: grandTotal, submittedBy: req.user.id, idempotencyKey: req.body.idempotencyKey || `invoice-${req.body.invoiceNumber}` }], { session });
    await session.commitTransaction();
    res.status(201).json({ success: true, data: { invoice } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});
router.post('/invoices/:id/issue', requirePermission('finance.manage'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const invoice = await M.Invoice.findOne({ _id: req.params.id, companyId: req.companyId, status: 'Draft' }).session(session);
    if (!invoice) throw new AppError(409, 'INVALID_INVOICE_STATE', 'Invoice is not in draft');
    if (invoice.submittedBy?.toString() === req.user.id) throw new AppError(403, 'SEGREGATION_OF_DUTIES', 'Submitter cannot issue invoice');
    if (!invoice.receivableAccountId || !invoice.incomeAccountId) throw new AppError(422, 'ACCOUNT_MAPPING_REQUIRED', 'Receivable and income accounts are required before issuing');
    if (invoice.projectId) await authorizeProject(req, invoice.projectId);
    const journal = await postBalancedJournal(session, {
      companyId: req.companyId, projectId: invoice.projectId, entryNumber: `JE-${invoice.invoiceNumber}`,
      entryDate: invoice.invoiceDate, referenceNumber: invoice.invoiceNumber, narration: `Invoice issuance ${invoice.invoiceNumber}`,
      lines: [
        { accountId: invoice.receivableAccountId, debit: invoice.grandTotal, credit: '0', partyType: 'Customer', partyId: invoice.customerId },
        { accountId: invoice.incomeAccountId, debit: '0', credit: invoice.grandTotal, partyType: 'Customer', partyId: invoice.customerId },
      ],
      userId: req.user.id, idempotencyKey: `invoice-issue-${invoice._id}`,
    });
    const updated = await M.Invoice.updateOne(
      { _id: invoice._id, companyId: req.companyId, status: 'Draft' },
      { $set: { status: 'Issued', approvedBy: req.user.id, postedJournalId: journal._id } },
      { session });
    if (updated.modifiedCount !== 1) throw new AppError(409, 'DUPLICATE_INVOICE_POSTING', 'Invoice issuance conflicted');
    await session.commitTransaction();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'INVOICE_ISSUED', entityType: 'Invoice', entityId: invoice._id });
    res.json({ success: true, data: { invoice: await M.Invoice.findById(invoice._id) } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});

router.get('/vendor-bills', requirePermission('finance.view'), paginated(M.VendorBill));
router.post('/vendor-bills', requirePermission('finance.manage'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    await validateProject(req);
    if (!await ConstructionModels.Vendor.exists({ _id: req.body.vendorId, companyId: req.companyId }).session(session)) throw new AppError(404, 'NOT_FOUND', 'Vendor not found in active company');
    if (!Array.isArray(req.body.lines) || req.body.lines.length === 0) throw new AppError(422, 'VALIDATION_ERROR', 'Vendor bill lines are required');
    const lines = (req.body.lines || []).map((line) => {
      const taxableValue = roundMoney(decimalValue(line.quantity) * decimalValue(line.rate));
      const tax = gstBreakup(taxableValue, decimalValue(line.gstRate), req.body.placeOfSupplyState, req.body.companyState);
      return { ...line, taxableValue, ...tax, amount: roundMoney(taxableValue + tax.taxTotal) };
    });
    const subtotal = roundMoney(lines.reduce((sum, line) => sum + decimalValue(line.taxableValue), 0));
    const taxTotal = roundMoney(lines.reduce((sum, line) => sum + decimalValue(line.taxTotal), 0));
    const grandTotal = roundMoney(subtotal + taxTotal - decimalValue(req.body.discount));
    const [bill] = await M.VendorBill.create([{ ...req.body, companyId: req.companyId, lines, subtotal, taxTotal, grandTotal, outstandingAmount: grandTotal, status: 'Submitted', submittedBy: req.user.id, idempotencyKey: req.body.idempotencyKey || `bill-${req.body.billNumber}` }], { session });
    await session.commitTransaction();
    res.status(201).json({ success: true, data: { bill } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});
router.post('/vendor-bills/:id/approve', requirePermission('finance.approve'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const bill = await M.VendorBill.findOne({ _id: req.params.id, companyId: req.companyId, status: 'Submitted' }).session(session);
    if (!bill) throw new AppError(409, 'INVALID_VENDOR_BILL_STATE', 'Vendor bill is not awaiting approval');
    if (bill.submittedBy?.toString() === req.user.id) throw new AppError(403, 'SEGREGATION_OF_DUTIES', 'Submitter cannot approve vendor bill');
    if (!bill.payableAccountId || !bill.purchaseAccountId) throw new AppError(422, 'ACCOUNT_MAPPING_REQUIRED', 'Payable and purchase accounts are required');
    if (bill.projectId) await authorizeProject(req, bill.projectId);
    const journal = await postBalancedJournal(session, {
      companyId: req.companyId, projectId: bill.projectId, entryNumber: `JE-${bill.billNumber}`,
      entryDate: bill.billDate, referenceNumber: bill.billNumber, narration: `Vendor bill approval ${bill.billNumber}`,
      lines: [
        { accountId: bill.purchaseAccountId, debit: bill.grandTotal, credit: '0', partyType: 'Vendor', partyId: bill.vendorId },
        { accountId: bill.payableAccountId, debit: '0', credit: bill.grandTotal, partyType: 'Vendor', partyId: bill.vendorId },
      ],
      userId: req.user.id, idempotencyKey: `vendor-bill-approve-${bill._id}`,
    });
    const updated = await M.VendorBill.updateOne(
      { _id: bill._id, companyId: req.companyId, status: 'Submitted' },
      { $set: { status: 'Approved', approvedBy: req.user.id, postedJournalId: journal._id } },
      { session });
    if (updated.modifiedCount !== 1) throw new AppError(409, 'DUPLICATE_VENDOR_BILL_APPROVAL', 'Vendor bill approval conflicted');
    await session.commitTransaction();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'VENDOR_BILL_APPROVED', entityType: 'VendorBill', entityId: bill._id });
    res.json({ success: true, data: { bill: await M.VendorBill.findById(bill._id) } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});

router.get('/payments', requirePermission('finance.view'), paginated(M.Payment));
router.post('/payments', requirePermission('finance.manage'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    await validateProject(req);
    if (req.body.partyType === 'Customer' && !await RealEstateModels.Customer.exists({ _id: req.body.partyId, companyId: req.companyId }).session(session)) throw new AppError(404, 'NOT_FOUND', 'Customer not found in active company');
    if (req.body.partyType === 'Vendor' && !await ConstructionModels.Vendor.exists({ _id: req.body.partyId, companyId: req.companyId }).session(session)) throw new AppError(404, 'NOT_FOUND', 'Vendor not found in active company');
    if (req.body.partyType === 'Contractor' && !await ConstructionModels.Contractor.exists({ _id: req.body.partyId, companyId: req.companyId }).session(session)) throw new AppError(404, 'NOT_FOUND', 'Contractor not found in active company');
    const amount = roundMoney(req.body.amount);
    if (amount <= 0) throw new AppError(422, 'VALIDATION_ERROR', 'Payment amount must be positive');
    let allocated = 0;
    const seen = new Set();
    for (const allocation of req.body.allocations || []) {
      const key = `${allocation.documentType}:${allocation.documentId}`;
      if (seen.has(key)) throw new AppError(409, 'DUPLICATE_ALLOCATION', 'The same document cannot be allocated twice');
      seen.add(key);
      allocated = roundMoney(allocated + decimalValue(allocation.amount));
      if (decimalValue(allocation.amount) <= 0) throw new AppError(422, 'INVALID_ALLOCATION', 'Allocation amount must be positive');
      if (allocation.documentType === 'Invoice') {
        const invoice = await M.Invoice.findOne({ _id: allocation.documentId, companyId: req.companyId }).session(session);
        if (!invoice) throw new AppError(404, 'NOT_FOUND', 'Invoice not found in active company');
        if (req.body.partyType === 'Customer' && invoice.customerId.toString() !== req.body.partyId.toString()) throw new AppError(409, 'PARTY_ALLOCATION_MISMATCH', 'Invoice belongs to another customer');
        if (req.body.partyType !== 'Customer') throw new AppError(409, 'PARTY_ALLOCATION_MISMATCH', 'Invoice allocations require a Customer party');
        if (decimalValue(allocation.amount) > decimalValue(invoice.outstandingAmount)) throw new AppError(409, 'OVERPAYMENT', 'Allocation exceeds invoice outstanding balance');
      }
      if (allocation.documentType === 'VendorBill') {
        const bill = await M.VendorBill.findOne({ _id: allocation.documentId, companyId: req.companyId }).session(session);
        if (!bill) throw new AppError(404, 'NOT_FOUND', 'Vendor bill not found in active company');
        if (req.body.partyType === 'Vendor' && bill.vendorId.toString() !== req.body.partyId.toString()) throw new AppError(409, 'PARTY_ALLOCATION_MISMATCH', 'Vendor bill belongs to another vendor');
        if (req.body.partyType !== 'Vendor') throw new AppError(409, 'PARTY_ALLOCATION_MISMATCH', 'Vendor bill allocations require a Vendor party');
        if (decimalValue(allocation.amount) > decimalValue(bill.outstandingAmount)) throw new AppError(409, 'OVERPAYMENT', 'Allocation exceeds vendor bill outstanding balance');
      }
    }
    if (allocated > amount) throw new AppError(422, 'OVER_ALLOCATION', 'Allocations cannot exceed payment amount');
    const [payment] = await M.Payment.create([{ ...req.body, companyId: req.companyId, amount, status: 'Pending', idempotencyKey: req.body.idempotencyKey || `payment-${req.body.reference}` }], { session });
    await session.commitTransaction();
    res.status(201).json({ success: true, data: { payment } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});
router.post('/payments/:id/confirm', requirePermission('finance.approve'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const payment = await M.Payment.findOne({ _id: req.params.id, companyId: req.companyId, status: 'Pending' }).session(session);
    if (!payment) throw new AppError(409, 'INVALID_PAYMENT_STATE', 'Payment is not pending');
    if (payment.projectId) await authorizeProject(req, payment.projectId);
    if (!payment.paymentAccountId || !payment.receivableOrPayableAccountId) throw new AppError(422, 'ACCOUNT_MAPPING_REQUIRED', 'Payment and offset accounts are required');
    const seen = new Set();
    let allocatedTotal = 0;
    for (const allocation of payment.allocations) {
      const key = `${allocation.documentType}:${allocation.documentId}`;
      if (seen.has(key)) throw new AppError(409, 'DUPLICATE_ALLOCATION', 'Payment contains duplicate allocations');
      seen.add(key);
      allocatedTotal = roundMoney(allocatedTotal + decimalValue(allocation.amount));
      let document;
      if (allocation.documentType === 'Invoice') document = await M.Invoice.findOne({ _id: allocation.documentId, companyId: req.companyId, status: { $ne: 'Cancelled' } }).session(session);
      if (allocation.documentType === 'VendorBill') document = await M.VendorBill.findOne({ _id: allocation.documentId, companyId: req.companyId, status: { $ne: 'Cancelled' } }).session(session);
      if (!document) throw new AppError(404, 'NOT_FOUND', 'Allocated document not found');
      if (allocation.documentType === 'Invoice' && (payment.partyType !== 'Customer' || document.customerId.toString() !== payment.partyId.toString())) throw new AppError(409, 'PARTY_ALLOCATION_MISMATCH', 'Invoice allocation party mismatch');
      if (allocation.documentType === 'VendorBill' && (payment.partyType !== 'Vendor' || document.vendorId.toString() !== payment.partyId.toString())) throw new AppError(409, 'PARTY_ALLOCATION_MISMATCH', 'Vendor bill allocation party mismatch');
      const outstanding = decimalValue(document.outstandingAmount);
      const applied = decimalValue(allocation.amount);
      if (applied > outstanding) throw new AppError(409, 'OVERPAYMENT', 'Payment would exceed outstanding balance');
      const remaining = roundMoney(outstanding - applied);
      document.outstandingAmount = remaining;
      document.status = remaining === 0 ? 'Paid' : 'Partially Paid';
      const changed = allocation.documentType === 'Invoice'
        ? await M.Invoice.updateOne({ _id: document._id, companyId: req.companyId, outstandingAmount: { $gte: applied } }, { $set: { outstandingAmount: remaining, status: remaining === 0 ? 'Paid' : 'Partially Paid' } }, { session })
        : await M.VendorBill.updateOne({ _id: document._id, companyId: req.companyId, outstandingAmount: { $gte: applied } }, { $set: { outstandingAmount: remaining, status: remaining === 0 ? 'Paid' : 'Partially Paid' } }, { session });
      if (changed.modifiedCount !== 1) throw new AppError(409, 'PAYMENT_ALLOCATION_CONFLICT', 'Allocation conflict detected');
    }
    if (allocatedTotal > decimalValue(payment.amount)) throw new AppError(409, 'OVER_ALLOCATION', 'Payment allocations exceed payment amount');
    const journal = await postBalancedJournal(session, {
      companyId: req.companyId, projectId: payment.projectId, entryNumber: `JE-${payment.receiptVoucherNumber || payment.reference}`,
      entryDate: payment.paymentDate, referenceNumber: payment.reference, narration: `Payment confirmation ${payment.reference}`,
      lines: payment.direction === 'Incoming'
        ? [{ accountId: payment.paymentAccountId, debit: payment.amount, credit: '0', partyType: payment.partyType, partyId: payment.partyId }, { accountId: payment.receivableOrPayableAccountId, debit: '0', credit: payment.amount, partyType: payment.partyType, partyId: payment.partyId }]
        : [{ accountId: payment.receivableOrPayableAccountId, debit: payment.amount, credit: '0', partyType: payment.partyType, partyId: payment.partyId }, { accountId: payment.paymentAccountId, debit: '0', credit: payment.amount, partyType: payment.partyType, partyId: payment.partyId }],
      userId: req.user.id, idempotencyKey: `payment-confirm-${payment._id}`,
    });
    const confirmed = await M.Payment.updateOne(
      { _id: payment._id, companyId: req.companyId, status: 'Pending' },
      { $set: { status: 'Confirmed', approvedBy: req.user.id, receiptVoucherNumber: req.body.receiptVoucherNumber || `PV-${Date.now()}`, postedJournalId: journal._id } },
      { session });
    if (confirmed.modifiedCount !== 1) throw new AppError(409, 'DUPLICATE_PAYMENT_CONFIRMATION', 'Payment confirmation conflicted');
    await session.commitTransaction();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'PAYMENT_CONFIRMED', entityType: 'Payment', entityId: payment._id });
    res.json({ success: true, data: { payment } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});

router.get('/expenses', requirePermission('finance.view'), paginated(M.Expense));
router.post('/expenses', requirePermission('expenses.manage'), async (req, res, next) => {
  try {
    if (req.body.projectId) await authorizeProject(req, req.body.projectId);
    const expense = await M.Expense.create({ ...req.body, companyId: req.companyId, submittedBy: req.user.id, status: 'Submitted', idempotencyKey: req.body.idempotencyKey || `expense-${req.body.expenseDate}-${Date.now()}` });
    res.status(201).json({ success: true, data: { expense } });
  } catch (error) { next(error); }
});
router.post('/expenses/:id/approve', requirePermission('expenses.approve'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const expense = await M.Expense.findOne({ _id: req.params.id, companyId: req.companyId, status: 'Submitted' }).session(session);
    if (!expense) throw new AppError(404, 'NOT_FOUND', 'Expense not found');
    if (expense.submittedBy?.toString() === req.user.id) throw new AppError(403, 'SEGREGATION_OF_DUTIES', 'Submitter cannot approve expense');
    if (expense.projectId) await authorizeProject(req, expense.projectId);
    if (req.body.status !== 'Rejected') {
      if (!expense.expenseAccountId || !expense.paymentAccountId) throw new AppError(422, 'ACCOUNT_MAPPING_REQUIRED', 'Expense and payment accounts are required');
      await postBalancedJournal(session, {
        companyId: req.companyId, projectId: expense.projectId, entryNumber: `JE-EXP-${expense._id}`,
        entryDate: expense.expenseDate, referenceNumber: expense._id.toString(), narration: `Expense approval ${expense.category}`,
        lines: [
          { accountId: expense.expenseAccountId, debit: expense.amount, credit: '0' },
          { accountId: expense.paymentAccountId, debit: '0', credit: expense.amount },
        ],
        userId: req.user.id, idempotencyKey: `expense-approved-${expense._id}`,
      });
    }
    const updated = await M.Expense.updateOne(
      { _id: expense._id, companyId: req.companyId, status: 'Submitted' },
      { $set: { status: req.body.status === 'Rejected' ? 'Rejected' : 'Approved', approvedBy: req.user.id, rejectionReason: req.body.rejectionReason } },
      { session });
    if (updated.modifiedCount !== 1) throw new AppError(409, 'DUPLICATE_EXPENSE_APPROVAL', 'Expense approval conflicted');
    await session.commitTransaction();
    res.json({ success: true, data: { expense } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});

router.get('/budgets', requirePermission('budgets.view'), paginated(M.ProjectBudget));
router.post('/budgets', requirePermission('budgets.manage'), async (req, res, next) => {
  try {
    await validateProject(req);
    const totalBudget = roundMoney((req.body.categories || []).reduce((sum, category) => sum + decimalValue(category.approvedAmount), 0));
    const budget = await M.ProjectBudget.create({ ...req.body, companyId: req.companyId, totalBudget, idempotencyKey: req.body.idempotencyKey || `budget-${req.body.projectId}-${Date.now()}` });
    res.status(201).json({ success: true, data: { budget } });
  } catch (error) { next(error); }
});
router.post('/budgets/:id/approve', requirePermission('budgets.approve'), async (req, res, next) => {
  try {
    const existing = await M.ProjectBudget.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Budget not found');
    await authorizeProject(req, existing.projectId);
    if (existing.submittedBy?.toString() === req.user.id) throw new AppError(403, 'SEGREGATION_OF_DUTIES', 'Submitter cannot approve budget');
    const budget = await M.ProjectBudget.findOneAndUpdate({ _id: req.params.id, companyId: req.companyId, status: { $in: ['Draft','Submitted','Revised'] } }, { status: 'Approved', approvedBy: req.user.id }, { new: true });
    if (!budget) throw new AppError(409, 'INVALID_BUDGET_STATE', 'Budget cannot be approved');
    res.json({ success: true, data: { budget } });
  } catch (error) { next(error); }
});

router.get('/approvals', requirePermission('approvals.view'), paginated(M.Approval));
router.post('/approvals', requirePermission('approvals.manage'), async (req, res, next) => {
  try {
    if (!req.body.entityType || !req.body.entityId || !Array.isArray(req.body.steps) || !req.body.steps.length) throw new AppError(422, 'VALIDATION_ERROR', 'Entity and sequential approval steps are required');
    if (await M.Approval.exists({ companyId: req.companyId, entityType: req.body.entityType, entityId: req.body.entityId, status: 'Pending' })) throw new AppError(409, 'DUPLICATE_APPROVAL', 'An approval workflow is already pending');
    let entity;
    switch (req.body.entityType) {
      case 'JournalEntry': entity = await M.JournalEntry.findOne({ _id: req.body.entityId, companyId: req.companyId }); break;
      case 'Invoice': entity = await M.Invoice.findOne({ _id: req.body.entityId, companyId: req.companyId }); break;
      case 'VendorBill': entity = await M.VendorBill.findOne({ _id: req.body.entityId, companyId: req.companyId }); break;
      case 'Payment': entity = await M.Payment.findOne({ _id: req.body.entityId, companyId: req.companyId }); break;
      case 'Expense': entity = await M.Expense.findOne({ _id: req.body.entityId, companyId: req.companyId }); break;
      case 'ProjectBudget': entity = await M.ProjectBudget.findOne({ _id: req.body.entityId, companyId: req.companyId }); break;
      default: throw new AppError(422, 'INVALID_ENTITY_TYPE', 'Unsupported approval entity');
    }
    if (!entity) throw new AppError(404, 'NOT_FOUND', 'Approval entity not found in active company');
    if (entity.projectId) await authorizeProject(req, entity.projectId);
    const approval = await M.Approval.create({
      companyId: req.companyId, entityType: req.body.entityType, entityId: req.body.entityId,
      documentNumber: req.body.documentNumber, requestedBy: req.user.id,
      steps: req.body.steps.map((step, index) => ({ ...step, step: index + 1 })),
      history: [{ action: 'Requested', by: req.user.id, comments: req.body.comments }],
    });
    const firstPending = approval.steps.find((step) => step.status === 'Pending');
    await Notification.create({ companyId: req.companyId, userId: req.user.id, title: 'Approval workflow created', message: `${approval.entityType} ${approval.documentNumber || approval.entityId} requires approval`, type: 'Approval' });
    res.status(201).json({ success: true, data: { approval } });
  } catch (error) { next(error); }
});
router.post('/approvals/:id/action', requirePermission('approvals.manage'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const approval = await M.Approval.findOne({ _id: req.params.id, companyId: req.companyId, status: 'Pending' }).session(session);
    if (!approval) throw new AppError(404, 'NOT_FOUND', 'Pending approval not found');
    let approvalEntity;
    switch (approval.entityType) {
      case 'Invoice': approvalEntity = await M.Invoice.findOne({ _id: approval.entityId, companyId: req.companyId }).session(session); break;
      case 'VendorBill': approvalEntity = await M.VendorBill.findOne({ _id: approval.entityId, companyId: req.companyId }).session(session); break;
      case 'Payment': approvalEntity = await M.Payment.findOne({ _id: approval.entityId, companyId: req.companyId }).session(session); break;
      case 'Expense': approvalEntity = await M.Expense.findOne({ _id: approval.entityId, companyId: req.companyId }).session(session); break;
      case 'ProjectBudget': approvalEntity = await M.ProjectBudget.findOne({ _id: approval.entityId, companyId: req.companyId }).session(session); break;
      case 'JournalEntry': approvalEntity = await M.JournalEntry.findOne({ _id: approval.entityId, companyId: req.companyId }).session(session); break;
    }
    if (!approvalEntity) throw new AppError(404, 'NOT_FOUND', 'Approval entity not found');
    if (approvalEntity.projectId) await authorizeProject(req, approvalEntity.projectId);
    const step = approval.steps.find((item) => item.step === approval.currentStep);
    if (!step) throw new AppError(409, 'APPROVAL_STATE', 'Approval step is unavailable');
    if (step.limitAmount) {
      let entityAmount = 0;
      let entity;
      switch (approval.entityType) {
        case 'Invoice': entity = await M.Invoice.findOne({ _id: approval.entityId, companyId: req.companyId }).session(session); break;
        case 'VendorBill': entity = await M.VendorBill.findOne({ _id: approval.entityId, companyId: req.companyId }).session(session); break;
        case 'Payment': entity = await M.Payment.findOne({ _id: approval.entityId, companyId: req.companyId }).session(session); break;
        case 'Expense': entity = await M.Expense.findOne({ _id: approval.entityId, companyId: req.companyId }).session(session); break;
        case 'ProjectBudget': entity = await M.ProjectBudget.findOne({ _id: approval.entityId, companyId: req.companyId }).session(session); break;
      }
      if (entity) entityAmount = decimalValue(entity.grandTotal || entity.amount || entity.totalBudget || 0);
      if (entityAmount > decimalValue(step.limitAmount) && req.body.action === 'Approved') throw new AppError(403, 'APPROVAL_LIMIT_EXCEEDED', 'Amount exceeds approver limit');
    }
    if (step.approverType === 'User' && step.approverId?.toString() !== req.user.id) throw new AppError(403, 'FORBIDDEN', 'This user is not the assigned approver');
    if (step.approverType === 'Role') {
      if (req.membership.roleId?.name !== step.approverRole && req.user.platformRole !== 'Super Admin') throw new AppError(403, 'FORBIDDEN', 'This role is not authorized');
    }
    if (approval.requestedBy?.toString() === req.user.id && req.body.action === 'Approved') throw new AppError(403, 'SEGREGATION_OF_DUTIES', 'Requester cannot approve their own transaction');
    const finalStatus = req.body.action !== 'Approved'
      ? 'Rejected'
      : approval.currentStep >= approval.steps.length ? 'Approved' : 'Pending';
    const nextStep = finalStatus === 'Pending' ? approval.currentStep + 1 : approval.currentStep;
    const changed = await M.Approval.updateOne(
      { _id: approval._id, companyId: req.companyId, status: 'Pending', currentStep: approval.currentStep, 'steps.step': approval.currentStep, 'steps.status': 'Pending' },
      {
        $set: { status: finalStatus, currentStep: nextStep, 'steps.$.status': req.body.action === 'Approved' ? 'Approved' : 'Rejected', 'steps.$.actedBy': req.user.id, 'steps.$.actedAt': new Date(), 'steps.$.comments': req.body.comments },
        $push: { history: { action: req.body.action, by: req.user.id, comments: req.body.comments } },
      },
      { session });
    if (changed.modifiedCount !== 1) throw new AppError(409, 'DUPLICATE_APPROVAL_ACTION', 'Approval action conflicted');
    approval.status = finalStatus;
    approval.currentStep = nextStep;
    await session.commitTransaction();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: `APPROVAL_${approval.status.toUpperCase()}`, entityType: 'Approval', entityId: approval._id });
    res.json({ success: true, data: { approval } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});

router.post('/approvals/:id/resubmit', requirePermission('approvals.manage'), async (req, res, next) => {
  try {
    const approval = await M.Approval.findOne({ _id: req.params.id, companyId: req.companyId, status: 'Rejected' });
    if (!approval) throw new AppError(409, 'INVALID_APPROVAL_STATE', 'Only rejected approvals can be resubmitted');
    if (approval.requestedBy?.toString() !== req.user.id) throw new AppError(403, 'FORBIDDEN', 'Only the requester can resubmit');
    let entity;
    switch (approval.entityType) {
      case 'Invoice': entity = await M.Invoice.findOne({ _id: approval.entityId, companyId: req.companyId }); break;
      case 'VendorBill': entity = await M.VendorBill.findOne({ _id: approval.entityId, companyId: req.companyId }); break;
      case 'Payment': entity = await M.Payment.findOne({ _id: approval.entityId, companyId: req.companyId }); break;
      case 'Expense': entity = await M.Expense.findOne({ _id: approval.entityId, companyId: req.companyId }); break;
      case 'ProjectBudget': entity = await M.ProjectBudget.findOne({ _id: approval.entityId, companyId: req.companyId }); break;
      case 'JournalEntry': entity = await M.JournalEntry.findOne({ _id: approval.entityId, companyId: req.companyId }); break;
    }
    if (!entity) throw new AppError(404, 'NOT_FOUND', 'Approval entity not found');
    if (entity.projectId) await authorizeProject(req, entity.projectId);
    const changed = await M.Approval.updateOne(
      { _id: approval._id, companyId: req.companyId, status: 'Rejected' },
      { $set: { status: 'Pending', currentStep: 1, 'steps.$[].status': 'Pending', 'steps.$[].actedBy': null, 'steps.$[].actedAt': null, 'steps.$[].comments': null }, $push: { history: { action: 'Resubmitted', by: req.user.id, comments: req.body.comments } } });
    if (changed.modifiedCount !== 1) throw new AppError(409, 'APPROVAL_RESUBMISSION_CONFLICT', 'Approval resubmission conflicted');
    res.json({ success: true, data: { approval: await M.Approval.findById(approval._id) } });
  } catch (error) { next(error); }
});

router.get('/reports/trial-balance', requirePermission('reports.view'), async (req, res, next) => {
  try {
    if (req.query.projectId) await authorizeProject(req, req.query.projectId);
    const authorizedProjectIds = !req.query.projectId && req.user.platformRole !== 'Super Admin'
      ? await getAuthorizedProjectIds(req)
      : null;
    const dateFilter = {};
    if (req.query.fromDate) dateFilter.$gte = new Date(req.query.fromDate);
    if (req.query.toDate) dateFilter.$lte = new Date(req.query.toDate);
    const entryFilter = { companyId: req.companyId, status: 'Posted', ...(req.query.projectId && { projectId: req.query.projectId }), ...(authorizedProjectIds && { projectId: { $in: authorizedProjectIds } }), ...(Object.keys(dateFilter).length && { entryDate: dateFilter }) };
    const accounts = await M.Account.find({ companyId: req.companyId, active: true }).sort({ code: 1 });
    const entries = await M.JournalEntry.find(entryFilter);
    const rows = accounts.map((account) => {
      const opening = decimalValue(account.openingBalance);
      const debitNormal = ['Assets', 'Expenses'].includes(account.category);
      let debit = debitNormal && opening > 0 ? opening : (!debitNormal && opening < 0 ? Math.abs(opening) : 0);
      let credit = !debitNormal && opening > 0 ? opening : (debitNormal && opening < 0 ? Math.abs(opening) : 0);
      for (const entry of entries) for (const line of entry.lines) if (line.accountId.toString() === account._id.toString()) {
        debit += decimalValue(line.debit); credit += decimalValue(line.credit);
      }
      debit = roundMoney(debit); credit = roundMoney(credit);
      return { accountId: account._id, code: account.code, name: account.name, category: account.category, debit, credit };
    });
    res.json({ success: true, data: {
      rows,
      totals: { debit: roundMoney(rows.reduce((sum, row) => sum + row.debit, 0)), credit: roundMoney(rows.reduce((sum, row) => sum + row.credit, 0)) },
    } });
  } catch (error) { next(error); }
});
router.get('/reports/profit-and-loss', requirePermission('reports.view'), async (req, res, next) => {
  try {
    if (req.query.projectId) await authorizeProject(req, req.query.projectId);
    const authorizedProjectIds = !req.query.projectId && req.user.platformRole !== 'Super Admin'
      ? await getAuthorizedProjectIds(req)
      : null;
    const dateFilter = {};
    if (req.query.fromDate) dateFilter.$gte = new Date(req.query.fromDate);
    if (req.query.toDate) dateFilter.$lte = new Date(req.query.toDate);
    const entryFilter = { companyId: req.companyId, status: 'Posted', ...(req.query.projectId && { projectId: req.query.projectId }), ...(authorizedProjectIds && { projectId: { $in: authorizedProjectIds } }), ...(Object.keys(dateFilter).length && { entryDate: dateFilter }) };
    const accounts = await M.Account.find({ companyId: req.companyId, category: { $in: ['Income','Expenses'] } });
    const entries = await M.JournalEntry.find(entryFilter);
    const rows = accounts.map((account) => {
      let debit = 0, credit = 0;
      for (const entry of entries) for (const line of entry.lines) if (line.accountId.toString() === account._id.toString()) {
        debit += decimalValue(line.debit); credit += decimalValue(line.credit);
      }
      return { accountId: account._id, code: account.code, name: account.name, category: account.category, debit: roundMoney(debit), credit: roundMoney(credit) };
    });
    const income = roundMoney(rows.filter((row) => row.category === 'Income').reduce((sum, row) => sum + row.credit - row.debit, 0));
    const expenses = roundMoney(rows.filter((row) => row.category === 'Expenses').reduce((sum, row) => sum + row.debit - row.credit, 0));
    res.json({ success: true, data: { incomeRows: rows.filter((row) => row.category === 'Income'), expenseRows: rows.filter((row) => row.category === 'Expenses'), income, expenses, netProfit: roundMoney(income - expenses) } });
  } catch (error) { next(error); }
});
router.get('/reports/balance-sheet', requirePermission('reports.view'), async (req, res, next) => {
  try {
    if (req.query.projectId) await authorizeProject(req, req.query.projectId);
    const authorizedProjectIds = !req.query.projectId && req.user.platformRole !== 'Super Admin'
      ? await getAuthorizedProjectIds(req)
      : null;
    const dateFilter = {};
    if (req.query.fromDate) dateFilter.$gte = new Date(req.query.fromDate);
    if (req.query.toDate) dateFilter.$lte = new Date(req.query.toDate);
    const entryFilter = { companyId: req.companyId, status: 'Posted', ...(req.query.projectId && { projectId: req.query.projectId }), ...(authorizedProjectIds && { projectId: { $in: authorizedProjectIds } }), ...(Object.keys(dateFilter).length && { entryDate: dateFilter }) };
    const accounts = await M.Account.find({ companyId: req.companyId, category: { $in: ['Assets','Liabilities','Equity','Income','Expenses'] } });
    const entries = await M.JournalEntry.find(entryFilter);
    const summarize = (category) => accounts.filter((account) => account.category === category).map((account) => {
      let balance = decimalValue(account.openingBalance);
      for (const entry of entries) for (const line of entry.lines) if (line.accountId.toString() === account._id.toString()) balance += category === 'Assets' ? decimalValue(line.debit) - decimalValue(line.credit) : decimalValue(line.credit) - decimalValue(line.debit);
      return { accountId: account._id, code: account.code, name: account.name, balance: roundMoney(balance) };
    });
    const assets = summarize('Assets'), liabilities = summarize('Liabilities'), equity = summarize('Equity');
    let netIncome = 0;
    for (const account of accounts.filter((item) => item.category === 'Income')) for (const entry of entries) for (const line of entry.lines) if (line.accountId.toString() === account._id.toString()) netIncome += decimalValue(line.credit) - decimalValue(line.debit);
    for (const account of accounts.filter((item) => item.category === 'Expenses')) for (const entry of entries) for (const line of entry.lines) if (line.accountId.toString() === account._id.toString()) netIncome -= decimalValue(line.debit) - decimalValue(line.credit);
    if (netIncome !== 0) equity.push({ accountId: null, code: 'CURRENT-EARNINGS', name: 'Current period net income', balance: roundMoney(netIncome) });
    const totalAssets = roundMoney(assets.reduce((sum, row) => sum + row.balance, 0));
    const totalLiabilitiesAndEquity = roundMoney(liabilities.reduce((sum, row) => sum + row.balance, 0) + equity.reduce((sum, row) => sum + row.balance, 0));
    res.json({ success: true, data: { assets, liabilities, equity, totalAssets, totalLiabilitiesAndEquity, balanced: totalAssets === totalLiabilitiesAndEquity } });
  } catch (error) { next(error); }
});
router.get('/reports/gst-summary', requirePermission('reports.view'), async (req, res, next) => {
  try {
    if (req.query.projectId) await authorizeProject(req, req.query.projectId);
    const authorizedProjectIds = !req.query.projectId && req.user.platformRole !== 'Super Admin'
      ? await getAuthorizedProjectIds(req)
      : null;
    const dateFilter = {};
    if (req.query.fromDate) dateFilter.$gte = new Date(req.query.fromDate);
    if (req.query.toDate) dateFilter.$lte = new Date(req.query.toDate);
    const filter = { companyId: req.companyId, status: { $in: ['Issued','Partially Paid','Paid','Overdue'] }, ...(req.query.projectId && { projectId: req.query.projectId }), ...(authorizedProjectIds && { projectId: { $in: authorizedProjectIds } }), ...(Object.keys(dateFilter).length && { invoiceDate: dateFilter }) };
    const billFilter = { companyId: req.companyId, status: { $in: ['Approved','Partially Paid','Paid','Overdue'] }, ...(req.query.projectId && { projectId: req.query.projectId }), ...(authorizedProjectIds && { projectId: { $in: authorizedProjectIds } }), ...(Object.keys(dateFilter).length && { billDate: dateFilter }) };
    const invoices = await M.Invoice.find(filter);
    const bills = await M.VendorBill.find(billFilter);
    const sumTax = (docs) => docs.reduce((sum, doc) => {
      for (const line of doc.lines) {
        sum.cgst += decimalValue(line.cgst); sum.sgst += decimalValue(line.sgst); sum.igst += decimalValue(line.igst); sum.taxable += decimalValue(line.taxableValue);
      }
      return sum;
    }, { taxable: 0, cgst: 0, sgst: 0, igst: 0 });
    const output = sumTax(invoices), input = sumTax(bills);
    res.json({ success: true, data: {
      outputTax: { ...output, total: roundMoney(output.cgst + output.sgst + output.igst) },
      inputTax: { ...input, total: roundMoney(input.cgst + input.sgst + input.igst) },
      netPayable: roundMoney(output.cgst + output.sgst + output.igst - input.cgst - input.sgst - input.igst),
    } });
  } catch (error) { next(error); }
});

export default router;
