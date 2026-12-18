import express from 'express';
import mongoose from 'mongoose';
import PDFDocument from 'pdfkit';
import { z } from 'zod';
import { authMiddleware } from '../../shared/auth.js';
import { tenantMiddleware, requirePermission, requireProjectAccess, getAuthorizedProjectIds, authorizeProject, authorizeExistingProjectRecord } from '../../shared/tenant.js';
import { validate } from '../../shared/validate.js';
import { AppError } from '../../shared/errors.js';
import { audit } from '../../shared/audit.js';
import Notification from '../notification/notification.model.js';
import { ConstructionModels as M } from './construction.models.js';

const router = express.Router();
router.use(authMiddleware, tenantMiddleware);
const oid = z.string().regex(/^[0-9a-fA-F]{24}$/);

function listRoute(path, Model, extraFilter = {}) {
  router.get(path, async (req, res, next) => {
    try {
      const page = Number(req.query.page || 1), limit = Math.min(Number(req.query.limit || 20), 100);
      const filter = { companyId: req.companyId, ...extraFilter };
      if (req.query.projectId) {
        await authorizeProject(req, req.query.projectId);
        filter.projectId = req.query.projectId;
      } else if (req.user.platformRole !== 'Super Admin') {
        const projectIds = await getAuthorizedProjectIds(req);
        if (Model.schema.path('projectId')) filter.projectId = { $in: projectIds };
      }
      if (req.query.status) filter.status = req.query.status;
      if (req.query.search) filter.$text = { $search: req.query.search };
      const [items, total] = await Promise.all([Model.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), Model.countDocuments(filter)]);
      res.json({ success: true, data: { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
    } catch (error) { next(error); }
  });
}
function createRoute(path, Model, permission) {
  router.post(path, requirePermission(permission), async (req, res, next) => {
    try {
      const data = { ...req.body, companyId: req.companyId };
      if (data.projectId) {
        await authorizeProject(req, data.projectId);
      }
      const item = await Model.create(data);
      await audit({ companyId: req.companyId, actorId: req.user.id, action: `${path.split('/').pop().toUpperCase()}_CREATED`, entityType: Model.modelName, entityId: item._id });
      res.status(201).json({ success: true, data: { item } });
    } catch (error) { next(error); }
  });
}

listRoute('/sites', M.Site); createRoute('/sites', M.Site, 'sites.create');
router.patch('/sites/:id', requirePermission('sites.update'), async (req, res, next) => {
  try {
    const existing = await authorizeExistingProjectRecord(req, M.Site, req.params.id);
    if (req.body.projectId) await authorizeProject(req, req.body.projectId);
    const item = await M.Site.findOneAndUpdate({ _id: existing._id, companyId: req.companyId }, req.body, { new: true, runValidators: true });
    if (!item) throw new AppError(404, 'NOT_FOUND', 'Site not found');
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'SITE_UPDATED', entityType: 'Site', entityId: item._id });
    res.json({ success: true, data: { item } });
  } catch (error) { next(error); }
});

listRoute('/dsr', M.DSR); createRoute('/dsr', M.DSR, 'siteReports.submit');
router.post('/dsr/:id/submit', requirePermission('siteReports.submit'), async (req, res, next) => {
  try {
    await authorizeExistingProjectRecord(req, M.DSR, req.params.id);
    const item = await M.DSR.findOneAndUpdate({ _id: req.params.id, companyId: req.companyId, status: 'Draft' }, { status: 'Submitted', $push: { revisions: { status: 'Submitted', comments: req.body.comments, changedBy: req.user.id } } }, { new: true });
    if (!item) throw new AppError(409, 'INVALID_DSR_STATE', 'Only a draft report can be submitted');
    await Notification.create({ companyId: req.companyId, userId: req.user.id, title: 'Daily site report submitted', message: `Report ${item._id} was submitted for review`, type: 'SiteReport' });
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'DSR_SUBMITTED', entityType: 'DailySiteReport', entityId: item._id });
    res.json({ success: true, data: { item } });
  } catch (error) { next(error); }
});
router.post('/dsr/:id/review', requirePermission('siteReports.approve'), async (req, res, next) => {
  try {
    await authorizeExistingProjectRecord(req, M.DSR, req.params.id);
    if (!['Approved', 'Rejected'].includes(req.body.status)) throw new AppError(422, 'VALIDATION_ERROR', 'Status must be Approved or Rejected');
    const item = await M.DSR.findOneAndUpdate({ _id: req.params.id, companyId: req.companyId, status: 'Submitted' }, {
      status: req.body.status, reviewComments: req.body.comments, reviewedBy: req.user.id,
      $push: { revisions: { status: req.body.status, comments: req.body.comments, changedBy: req.user.id } },
    }, { new: true });
    if (!item) throw new AppError(409, 'INVALID_DSR_STATE', 'Only a submitted report can be reviewed');
    await audit({ companyId: req.companyId, actorId: req.user.id, action: `DSR_${req.body.status.toUpperCase()}`, entityType: 'DailySiteReport', entityId: item._id });
    res.json({ success: true, data: { item } });
  } catch (error) { next(error); }
});
router.get('/dsr/:id/pdf', async (req, res, next) => {
  try {
    await authorizeExistingProjectRecord(req, M.DSR, req.params.id);
    const item = await M.DSR.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!item) throw new AppError(404, 'NOT_FOUND', 'Daily site report not found');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="dsr-${item._id}.pdf"`);
    const pdf = new PDFDocument({ margin: 50 });
    pdf.pipe(res);
    pdf.fontSize(18).text('KRAVI BUILD - Daily Site Report');
    pdf.moveDown().fontSize(11);
    pdf.text(`Report ID: ${item._id}`);
    pdf.text(`Reporting date: ${item.reportingDate?.toISOString().slice(0, 10) || '-'}`);
    pdf.text(`Status: ${item.status}`);
    pdf.text(`Weather: ${item.weather || '-'}`);
    pdf.moveDown().text(`Work completed: ${item.workCompleted || '-'}`);
    pdf.moveDown().text(`Work pending: ${item.workPending || '-'}`);
    pdf.moveDown().text(`Labour count: ${item.labourCount || 0}`);
    pdf.moveDown().text(`Delay reasons: ${item.delayReasons || '-'}`);
    pdf.moveDown().text(`Safety observations: ${item.safetyObservations || '-'}`);
    pdf.moveDown().text(`Engineer remarks: ${item.engineerRemarks || '-'}`);
    pdf.end();
  } catch (error) { next(error); }
});

listRoute('/tasks', M.Task); createRoute('/tasks', M.Task, 'tasks.manage');
router.patch('/tasks/:id', requirePermission('tasks.manage'), async (req, res, next) => {
  try {
    await authorizeExistingProjectRecord(req, M.Task, req.params.id);
    if (req.body.dependencies) {
      const visiting = new Set([req.params.id]);
      const hasCycle = async (taskId) => {
        const task = await M.Task.findOne({ _id: taskId, companyId: req.companyId });
        for (const dep of task?.dependencies || []) {
          if (visiting.has(dep.toString())) return true;
          visiting.add(dep.toString());
          if (await hasCycle(dep)) return true;
        }
        return false;
      };
      if (req.body.dependencies.includes(req.params.id) || await hasCycle(req.params.id)) throw new AppError(422, 'INVALID_DEPENDENCY', 'Dependency cycle is not allowed');
    }
    const item = await M.Task.findOneAndUpdate({ _id: req.params.id, companyId: req.companyId }, req.body, { new: true, runValidators: true });
    if (!item) throw new AppError(404, 'NOT_FOUND', 'Task not found');
    res.json({ success: true, data: { item } });
  } catch (error) { next(error); }
});

listRoute('/boq', M.BOQ); createRoute('/boq', M.BOQ, 'boq.manage');
router.post('/boq/:id/revise', requirePermission('boq.manage'), async (req, res, next) => {
  try {
    await authorizeExistingProjectRecord(req, M.BOQ, req.params.id);
    const original = await M.BOQ.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!original) throw new AppError(404, 'NOT_FOUND', 'BOQ not found');
    if (original.status !== 'Approved') throw new AppError(409, 'BOQ_NOT_APPROVED', 'Only approved BOQs can be revised');
    const revised = await M.BOQ.create({ ...original.toObject(), _id: undefined, version: original.version + 1, status: 'Revised', parentVersionId: original._id, revisions: [{ version: original.version + 1, changedBy: req.user.id, reason: req.body.reason }] });
    await M.BOQ.updateOne({ _id: original._id }, { status: 'Revised' });
    res.status(201).json({ success: true, data: { item: revised } });
  } catch (error) { next(error); }
});
router.post('/boq/:id/approve', requirePermission('boq.approve'), async (req, res, next) => {
  try {
    await authorizeExistingProjectRecord(req, M.BOQ, req.params.id);
    const item = await M.BOQ.findOneAndUpdate({ _id: req.params.id, companyId: req.companyId, status: { $in: ['Draft', 'Revised'] } }, { status: 'Approved', approvedBy: req.user.id }, { new: true });
    if (!item) throw new AppError(409, 'INVALID_BOQ_STATE', 'BOQ cannot be approved');
    res.json({ success: true, data: { item } });
  } catch (error) { next(error); }
});

listRoute('/materials', M.Material); createRoute('/materials', M.Material, 'inventory.manage');
listRoute('/warehouses', M.Warehouse); createRoute('/warehouses', M.Warehouse, 'inventory.manage');
listRoute('/stock', M.StockBalance);
router.post('/stock/transactions', requirePermission('inventory.manage'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const b = req.body;
    if (b.projectId) await authorizeProject(req, b.projectId);
    if (!b.transactionKey || !b.type || !b.quantity || b.quantity <= 0) throw new AppError(422, 'VALIDATION_ERROR', 'Transaction key, type and positive quantity are required');
    if (await M.StockTransaction.exists({ companyId: req.companyId, transactionKey: b.transactionKey }).session(session)) throw new AppError(409, 'DUPLICATE_TRANSACTION', 'Transaction has already been processed');
    const material = await M.Material.findOne({ _id: b.materialId, companyId: req.companyId }).session(session);
    const warehouse = await M.Warehouse.findOne({ _id: b.warehouseId, companyId: req.companyId }).session(session);
    if (!material || !warehouse) throw new AppError(404, 'NOT_FOUND', 'Material or warehouse not found');
    let balance = await M.StockBalance.findOne({ companyId: req.companyId, warehouseId: warehouse._id, materialId: material._id }).session(session);
    const transfer = b.type === 'Transfer';
    if (transfer && b.destinationWarehouseId) {
      if (!await M.Warehouse.exists({ _id: b.destinationWarehouseId, companyId: req.companyId }).session(session)) throw new AppError(404, 'NOT_FOUND', 'Destination warehouse not found');
    }
    const delta = ['Receipt', 'Return'].includes(b.type) ? b.quantity : b.type === 'Transfer' ? -b.quantity : -b.quantity;
    const current = balance?.quantity || 0;
    if (['Issue', 'Transfer', 'Consumption', 'Damaged'].includes(b.type) && current - b.quantity < 0) throw new AppError(409, 'NEGATIVE_STOCK', 'Insufficient stock');
    if (b.type === 'Adjustment') {
      if (!balance) balance = await M.StockBalance.create([{ companyId: req.companyId, warehouseId: warehouse._id, materialId: material._id, quantity: b.quantity }], { session }).then(v => v[0]);
      else { balance.quantity = b.quantity; await balance.save({ session }); }
    } else {
      if (!balance) balance = await M.StockBalance.create([{ companyId: req.companyId, warehouseId: warehouse._id, materialId: material._id, quantity: Math.max(0, delta) }], { session }).then(v => v[0]);
      else { balance.quantity = current + delta; await balance.save({ session }); }
      if (transfer && b.destinationWarehouseId) {
        let dest = await M.StockBalance.findOne({ companyId: req.companyId, warehouseId: b.destinationWarehouseId, materialId: material._id }).session(session);
        if (!dest) dest = await M.StockBalance.create([{ companyId: req.companyId, warehouseId: b.destinationWarehouseId, materialId: material._id, quantity: b.quantity }], { session }).then(v => v[0]);
        else { dest.quantity += b.quantity; await dest.save({ session }); }
      }
    }
    const transaction = await M.StockTransaction.create([{ ...b, companyId: req.companyId, performedBy: req.user.id }], { session });
    await session.commitTransaction();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'STOCK_TRANSACTION_POSTED', entityType: 'StockTransaction', entityId: transaction[0]._id });
    if (balance.quantity <= material.reorderLevel) {
      await Notification.create({ companyId: req.companyId, userId: req.user.id, title: 'Stock below reorder level', message: `${material.name} stock is at or below reorder level`, type: 'Inventory' });
    }
    res.status(201).json({ success: true, data: { transaction: transaction[0], balance } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});
router.get('/stock/ledger', async (req, res, next) => {
  try {
    const filter = { companyId: req.companyId };
    if (req.query.projectId) {
      await authorizeProject(req, req.query.projectId);
      filter.projectId = req.query.projectId;
    } else if (req.user.platformRole !== 'Super Admin') {
      const projectIds = await getAuthorizedProjectIds(req);
      filter.projectId = { $in: projectIds };
    }
    if (req.query.materialId) filter.materialId = req.query.materialId;
    if (req.query.warehouseId) filter.warehouseId = req.query.warehouseId;
    const items = await M.StockTransaction.find(filter).sort({ createdAt: -1 }).limit(100);
    res.json({ success: true, data: { items } });
  } catch (error) { next(error); }
});

listRoute('/vendors', M.Vendor); createRoute('/vendors', M.Vendor, 'vendors.manage');
listRoute('/purchase-orders', M.PurchaseOrder); createRoute('/purchase-orders', M.PurchaseOrder, 'purchases.create');
router.post('/purchase-orders/:id/approve', requirePermission('purchases.approve'), async (req, res, next) => {
  try {
    await authorizeExistingProjectRecord(req, M.PurchaseOrder, req.params.id);
    const item = await M.PurchaseOrder.findOneAndUpdate({ _id: req.params.id, companyId: req.companyId, status: 'Pending Approval' }, { status: 'Approved', $push: { approvals: { action: 'Approved', by: req.user.id, comments: req.body.comments } } }, { new: true });
    if (!item) throw new AppError(409, 'INVALID_PO_STATE', 'PO is not pending approval');
    res.json({ success: true, data: { item } });
  } catch (error) { next(error); }
});
router.post('/purchase-orders/:id/goods-received', requirePermission('purchases.create'), async (req, res, next) => {
  try {
    await authorizeExistingProjectRecord(req, M.PurchaseOrder, req.params.id);
    const item = await M.PurchaseOrder.findOneAndUpdate({ _id: req.params.id, companyId: req.companyId, status: 'Approved' }, { status: 'Partially Received', $push: { goodsReceipts: { quantity: req.body.quantity, receivedAt: new Date(), inspected: Boolean(req.body.inspected), receivedBy: req.user.id } } }, { new: true });
    if (!item) throw new AppError(409, 'INVALID_PO_STATE', 'PO must be approved before goods receipt');
    res.json({ success: true, data: { item } });
  } catch (error) { next(error); }
});

listRoute('/contractors', M.Contractor); createRoute('/contractors', M.Contractor, 'contractors.manage');
listRoute('/contractor-bills', M.ContractorBill); createRoute('/contractor-bills', M.ContractorBill, 'contractors.manage');
router.post('/contractor-bills/:id/approve', requirePermission('contractors.manage'), async (req, res, next) => {
  try {
    await authorizeExistingProjectRecord(req, M.ContractorBill, req.params.id);
    const bill = await M.ContractorBill.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!bill) throw new AppError(404, 'NOT_FOUND', 'Contractor bill not found');
    const entries = bill.measurementEntries || [];
    const gross = entries.reduce((sum, entry) => sum + Number(entry.amount?.toString() || 0), 0);
    const net = gross - Number(bill.advance?.toString() || 0) - Number(bill.retention?.toString() || 0) - Number(bill.deductions?.toString() || 0);
    bill.grossAmount = gross; bill.netAmount = net; bill.status = 'Approved'; bill.approvedBy = req.user.id;
    await bill.save();
    res.json({ success: true, data: { item: bill } });
  } catch (error) { next(error); }
});

listRoute('/labour', M.Labour); createRoute('/labour', M.Labour, 'labour.manage');
listRoute('/attendance', M.Attendance); createRoute('/attendance', M.Attendance, 'labour.manage');
listRoute('/equipment', M.Equipment); createRoute('/equipment', M.Equipment, 'machinery.manage');
listRoute('/quality-inspections', M.QualityInspection); createRoute('/quality-inspections', M.QualityInspection, 'quality.manage');
listRoute('/safety-incidents', M.SafetyIncident); createRoute('/safety-incidents', M.SafetyIncident, 'safety.manage');

export default router;
