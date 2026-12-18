import express from 'express';
import mongoose from 'mongoose';
import { authMiddleware } from '../../shared/auth.js';
import { tenantMiddleware, requirePermission, getAuthorizedProjectIds, authorizeProject, authorizeExistingProjectRecord } from '../../shared/tenant.js';
import { AppError } from '../../shared/errors.js';
import { audit } from '../../shared/audit.js';
import Notification from '../notification/notification.model.js';
import { RealEstateModels as M } from './real-estate.models.js';

const router = express.Router();
router.use(authMiddleware, tenantMiddleware);

function listRoute(path, Model) {
  router.get(path, async (req, res, next) => {
    try {
      const page = Number(req.query.page || 1), limit = Math.min(Number(req.query.limit || 20), 100);
      const filter = { companyId: req.companyId };
      if (req.query.projectId) {
        await authorizeProject(req, req.query.projectId);
        filter.projectId = req.query.projectId;
      } else if (req.user.platformRole !== 'Super Admin' && Model.schema.path('projectId')) {
        const projectIds = await getAuthorizedProjectIds(req);
        filter.projectId = { $in: projectIds };
      }
      if (req.query.status) filter.status = req.query.status;
      if (req.query.availabilityStatus) filter.availabilityStatus = req.query.availabilityStatus;
      if (req.query.search) {
        const term = req.query.search;
        filter.$or = [{ name: { $regex: term, $options: 'i' } }, { mobile: { $regex: term, $options: 'i' } }, { unitNumber: { $regex: term, $options: 'i' } }];
      }
      const [items, total] = await Promise.all([Model.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), Model.countDocuments(filter)]);
      res.json({ success: true, data: { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
    } catch (error) { next(error); }
  });
}
async function requireProjectMembership(req) {
  if (!req.body.projectId && !req.query.projectId) return;
  const projectId = req.body.projectId || req.query.projectId;
  await authorizeProject(req, projectId);
}
function createRoute(path, Model, permission) {
  router.post(path, requirePermission(permission), async (req, res, next) => {
    try {
      await requireProjectMembership(req);
      if (Model.modelName === 'Lead') {
        const duplicate = await M.Lead.findOne({ companyId: req.companyId, $or: [{ mobile: req.body.mobile }, ...(req.body.email ? [{ email: req.body.email }] : [])] });
        if (duplicate) throw new AppError(409, 'DUPLICATE_LEAD', 'A lead already exists with this contact. Confirmation is required before merging.');
      }
      const item = await Model.create({ ...req.body, companyId: req.companyId });
      await audit({ companyId: req.companyId, actorId: req.user.id, action: `${path.split('/').pop().toUpperCase()}_CREATED`, entityType: Model.modelName, entityId: item._id });
      res.status(201).json({ success: true, data: { item } });
    } catch (error) { next(error); }
  });
}

listRoute('/leads', M.Lead); createRoute('/leads', M.Lead, 'crm.manage');
router.patch('/leads/:id', requirePermission('crm.manage'), async (req, res, next) => {
  try {
    await authorizeExistingProjectRecord(req, M.Lead, req.params.id);
    const item = await M.Lead.findOneAndUpdate({ _id: req.params.id, companyId: req.companyId }, req.body, { new: true, runValidators: true });
    if (!item) throw new AppError(404, 'NOT_FOUND', 'Lead not found');
    res.json({ success: true, data: { item } });
  } catch (error) { next(error); }
});
router.post('/leads/:id/activity', requirePermission('crm.manage'), async (req, res, next) => {
  try {
    await authorizeExistingProjectRecord(req, M.Lead, req.params.id);
    const item = await M.Lead.findOneAndUpdate({ _id: req.params.id, companyId: req.companyId }, { $push: { activities: { type: req.body.type, notes: req.body.notes, by: req.user.id } } }, { new: true });
    if (!item) throw new AppError(404, 'NOT_FOUND', 'Lead not found');
    res.json({ success: true, data: { item } });
  } catch (error) { next(error); }
});
router.post('/leads/:id/assign', requirePermission('leads.assign'), async (req, res, next) => {
  try {
    await authorizeExistingProjectRecord(req, M.Lead, req.params.id);
    const item = await M.Lead.findOneAndUpdate({ _id: req.params.id, companyId: req.companyId }, { assignedSalespersonId: req.body.assignedSalespersonId }, { new: true });
    if (!item) throw new AppError(404, 'NOT_FOUND', 'Lead not found');
    res.json({ success: true, data: { item } });
  } catch (error) { next(error); }
});

listRoute('/channel-partners', M.ChannelPartner); createRoute('/channel-partners', M.ChannelPartner, 'crm.manage');
listRoute('/buildings', M.Building); createRoute('/buildings', M.Building, 'properties.manage');
listRoute('/wings', M.Wing); createRoute('/wings', M.Wing, 'properties.manage');
listRoute('/floors', M.Floor); createRoute('/floors', M.Floor, 'properties.manage');
listRoute('/units', M.Unit); createRoute('/units', M.Unit, 'units.manage');
router.patch('/units/:id', requirePermission('units.manage'), async (req, res, next) => {
  try {
    await authorizeExistingProjectRecord(req, M.Unit, req.params.id);
    const current = await M.Unit.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!current) throw new AppError(404, 'NOT_FOUND', 'Unit not found');
    if (req.body.currentPrice && req.body.currentPrice !== current.currentPrice?.toString()) {
      req.body.priceHistory = [...(current.priceHistory || []).slice(-49), { price: req.body.currentPrice, changedBy: req.user.id }];
    }
    const item = await M.Unit.findOneAndUpdate({ _id: current._id }, req.body, { new: true, runValidators: true });
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'UNIT_UPDATED', entityType: 'Unit', entityId: item._id });
    res.json({ success: true, data: { item } });
  } catch (error) { next(error); }
});

listRoute('/customers', M.Customer); createRoute('/customers', M.Customer, 'customers.manage');
router.patch('/customers/:id', requirePermission('customers.manage'), async (req, res, next) => {
  try {
    const item = await M.Customer.findOneAndUpdate({ _id: req.params.id, companyId: req.companyId }, req.body, { new: true, runValidators: true });
    if (!item) throw new AppError(404, 'NOT_FOUND', 'Customer not found');
    res.json({ success: true, data: { item } });
  } catch (error) { next(error); }
});

listRoute('/bookings', M.Booking);
router.post('/units/:id/reserve', requirePermission('bookings.create'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    await authorizeExistingProjectRecord(req, M.Unit, req.params.id);
    session.startTransaction();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const unit = await M.Unit.findOneAndUpdate(
      { _id: req.params.id, companyId: req.companyId, availabilityStatus: 'Available' },
      { availabilityStatus: 'Reserved', reservedBy: req.user.id, reservationExpiresAt: expiresAt },
      { new: true, session });
    if (!unit) throw new AppError(409, 'UNIT_NOT_AVAILABLE', 'Unit is not available');
    await session.commitTransaction();
    res.status(201).json({ success: true, data: { unit, reservationExpiresAt: expiresAt } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});
router.post('/bookings', requirePermission('bookings.create'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    await requireProjectMembership(req);
    const unit = await M.Unit.findOne({
      _id: req.body.unitId, companyId: req.companyId, projectId: req.body.projectId,
      availabilityStatus: { $in: ['Available', 'Reserved'] },
    }).session(session);
    if (!unit) throw new AppError(409, 'UNIT_NOT_AVAILABLE', 'Unit is not available');
    if (unit.availabilityStatus === 'Reserved' && (unit.reservedBy?.toString() !== req.user.id && req.user.platformRole !== 'Super Admin')) throw new AppError(409, 'UNIT_RESERVED', 'Unit is reserved by another user');
    if (unit.reservationExpiresAt && unit.reservationExpiresAt < new Date() && unit.availabilityStatus === 'Reserved') throw new AppError(409, 'RESERVATION_EXPIRED', 'Unit reservation expired');
    const customer = await M.Customer.findOne({ _id: req.body.customerId, companyId: req.companyId }).session(session);
    if (!customer) throw new AppError(404, 'NOT_FOUND', 'Customer not found');
    const result = await M.Unit.updateOne(
      { _id: unit._id, companyId: req.companyId, availabilityStatus: unit.availabilityStatus },
      { availabilityStatus: 'Agreement Pending' },
      { session });
    if (result.modifiedCount !== 1) throw new AppError(409, 'UNIT_CONFIRMATION_CONFLICT', 'Unit availability changed');
    const number = req.body.bookingNumber || `BKG-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const [booking] = await M.Booking.create([{ ...req.body, companyId: req.companyId, bookingNumber: number, status: req.body.status === 'Confirmed' ? 'Pending Approval' : 'Draft' }], { session });
    await session.commitTransaction();
    await Notification.create({ companyId: req.companyId, userId: req.user.id, title: 'Unit booking submitted', message: `Booking ${booking.bookingNumber} requires approval`, type: 'Booking' });
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'BOOKING_CREATED', entityType: 'Booking', entityId: booking._id });
    res.status(201).json({ success: true, data: { booking } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});
router.post('/bookings/:id/approve', requirePermission('bookings.approve'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    await authorizeExistingProjectRecord(req, M.Booking, req.params.id);
    session.startTransaction();
    const booking = await M.Booking.findOne({ _id: req.params.id, companyId: req.companyId }).session(session);
    if (!booking) throw new AppError(404, 'NOT_FOUND', 'Booking not found');
    if (booking.status === 'Confirmed') throw new AppError(409, 'BOOKING_ALREADY_APPROVED', 'Booking is already confirmed');
    const unit = await M.Unit.findOneAndUpdate({ _id: booking.unitId, companyId: req.companyId, availabilityStatus: { $in: ['Agreement Pending', 'Reserved'] } }, { availabilityStatus: 'Booked', reservedBy: null, reservationExpiresAt: null }, { new: true, session });
    if (!unit) throw new AppError(409, 'UNIT_NOT_AVAILABLE', 'Unit availability changed');
    booking.status = 'Confirmed';
    booking.approvals.push({ action: 'Confirmed', by: req.user.id, comments: req.body.comments });
    await booking.save({ session });
    await session.commitTransaction();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'BOOKING_APPROVED', entityType: 'Booking', entityId: booking._id });
    res.json({ success: true, data: { booking } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});

listRoute('/agreements', M.Agreement); createRoute('/agreements', M.Agreement, 'agreements.manage');
listRoute('/payment-schedules', M.PaymentSchedule); createRoute('/payment-schedules', M.PaymentSchedule, 'collections.manage');
listRoute('/collections', M.Collection);
router.post('/collections', requirePermission('collections.manage'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    await requireProjectMembership(req);
    const booking = await M.Booking.findOne({ _id: req.body.bookingId, companyId: req.companyId }).session(session);
    const customer = await M.Customer.findOne({ _id: req.body.customerId, companyId: req.companyId }).session(session);
    if (!booking || !customer) throw new AppError(404, 'NOT_FOUND', 'Booking or customer not found');
    const [collection] = await M.Collection.create([{ ...req.body, companyId: req.companyId, status: 'Pending Confirmation' }], { session });
    await session.commitTransaction();
    res.status(201).json({ success: true, data: { collection } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});
router.post('/collections/:id/confirm', requirePermission('collections.manage'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const collection = await M.Collection.findOne({ _id: req.params.id, companyId: req.companyId, status: 'Pending Confirmation' }).session(session);
    if (!collection) throw new AppError(409, 'INVALID_COLLECTION_STATE', 'Collection is not pending confirmation');
    await authorizeProject(req, collection.projectId);
    collection.status = 'Confirmed'; collection.confirmedBy = req.user.id;
    collection.receiptNumber = req.body.receiptNumber || `RCPT-${Date.now()}`;
    await collection.save({ session });
    if (collection.scheduleId) {
      const schedule = await M.PaymentSchedule.findOne({ _id: collection.scheduleId, companyId: req.companyId }).session(session);
      if (schedule) {
        const received = Number(schedule.receivedAmount?.toString() || 0) + Number(collection.amount.toString());
        const outstanding = Math.max(0, Number(schedule.amount?.toString() || 0) - received);
        schedule.receivedAmount = received;
        schedule.outstandingAmount = outstanding;
        schedule.status = outstanding === 0 ? 'Paid' : 'Partially Paid';
        await schedule.save({ session });
      }
    }
    await session.commitTransaction();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'COLLECTION_CONFIRMED', entityType: 'Collection', entityId: collection._id });
    res.json({ success: true, data: { collection } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});

listRoute('/cancellations', M.Cancellation);
router.post('/cancellations', requirePermission('bookings.cancel'), async (req, res, next) => {
  try {
    const booking = await M.Booking.findOne({ _id: req.body.bookingId, companyId: req.companyId });
    if (!booking) throw new AppError(404, 'NOT_FOUND', 'Booking not found');
    await authorizeProject(req, booking.projectId);
    if (booking.status === 'Cancelled') throw new AppError(409, 'ALREADY_CANCELLED', 'Booking is already cancelled');
    const item = await M.Cancellation.create({ ...req.body, companyId: req.companyId, projectId: booking.projectId, unitId: booking.unitId, requestedBy: req.user.id, status: 'Requested' });
    res.status(201).json({ success: true, data: { cancellation: item } });
  } catch (error) { next(error); }
});
router.post('/cancellations/:id/approve', requirePermission('bookings.cancel'), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    await authorizeExistingProjectRecord(req, M.Cancellation, req.params.id);
    session.startTransaction();
    const cancellation = await M.Cancellation.findOne({ _id: req.params.id, companyId: req.companyId, status: 'Requested' }).session(session);
    if (!cancellation) throw new AppError(409, 'INVALID_CANCELLATION_STATE', 'Cancellation is not pending');
    const booking = await M.Booking.findOne({ _id: cancellation.bookingId, companyId: req.companyId }).session(session);
    const unit = await M.Unit.findOneAndUpdate({ _id: cancellation.unitId, companyId: req.companyId }, { availabilityStatus: 'Available', reservedBy: null, reservationExpiresAt: null }, { new: true, session });
    if (!booking || !unit) throw new AppError(404, 'NOT_FOUND', 'Booking or unit not found');
    booking.status = 'Cancelled';
    await booking.save({ session });
    cancellation.status = 'Approved'; cancellation.refundStatus = req.body.refundStatus || 'Pending'; cancellation.refundAmount = req.body.refundAmount || 0; cancellation.approvedBy = req.user.id;
    await cancellation.save({ session });
    await session.commitTransaction();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'BOOKING_CANCELLED', entityType: 'Booking', entityId: booking._id });
    res.json({ success: true, data: { booking, cancellation } });
  } catch (error) { await session.abortTransaction(); next(error); } finally { await session.endSession(); }
});

export default router;
