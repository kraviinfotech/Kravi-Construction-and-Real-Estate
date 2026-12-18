import express from 'express';
import { z } from 'zod';
import User from './user.model.js';
import Membership from '../membership/membership.model.js';
import AuditLog from '../audit/audit.model.js';
import { authMiddleware } from '../../shared/auth.js';
import { tenantMiddleware, requirePermission } from '../../shared/tenant.js';
import { validate } from '../../shared/validate.js';
import { audit } from '../../shared/audit.js';
import { AppError } from '../../shared/errors.js';

const router = express.Router();
router.use(authMiddleware, tenantMiddleware);
router.get('/', requirePermission('users.view'), async (req, res, next) => {
  try {
    const page = Number(req.query.page || 1), limit = Math.min(Number(req.query.limit || 20), 100);
    const filter = { companyId: req.companyId };
    if (req.query.status) filter.status = req.query.status;
    const memberships = await Membership.find(filter).populate('userId').populate('roleId').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit);
    const total = await Membership.countDocuments(filter);
    let items = memberships.filter((m) => m.userId);
    if (req.query.search) {
      const search = req.query.search.toLowerCase();
      items = items.filter((m) => m.userId.name.toLowerCase().includes(search) || m.userId.email.includes(search));
    }
    res.json({ success: true, data: { items: items.map((m) => ({ id: m.userId._id, name: m.userId.name, email: m.userId.email, status: m.status === 'Active' ? m.userId.status : m.status, role: m.roleId?.name, membershipId: m._id })), pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
  } catch (error) { next(error); }
});
router.patch('/:membershipId', requirePermission('users.manage'), validate(z.object({ params: z.object({ membershipId: z.string() }), body: z.object({ roleId: z.string().optional(), status: z.enum(['Active','Inactive','Invited']).optional(), name: z.string().optional(), phone: z.string().optional() }) })), async (req, res, next) => {
  try {
    const membership = await Membership.findOne({ _id: req.params.membershipId, companyId: req.companyId });
    if (!membership) throw new AppError(404, 'NOT_FOUND', 'Membership not found');
    if (req.validated.body.roleId) membership.roleId = req.validated.body.roleId;
    if (req.validated.body.status) membership.status = req.validated.body.status;
    await membership.save();
    if (req.validated.body.name || req.validated.body.phone) await User.findByIdAndUpdate(membership.userId, { ...(req.validated.body.name && { name: req.validated.body.name }), ...(req.validated.body.phone && { phone: req.validated.body.phone }) });
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'MEMBERSHIP_UPDATED', entityType: 'Membership', entityId: membership._id });
    res.json({ success: true, data: { membership } });
  } catch (error) { next(error); }
});
router.get('/:membershipId/activity', requirePermission('users.view'), async (req, res, next) => {
  try {
    const membership = await Membership.findOne({ _id: req.params.membershipId, companyId: req.companyId });
    if (!membership) throw new AppError(404, 'NOT_FOUND', 'Membership not found');
    const items = await AuditLog.find({ companyId: req.companyId, $or: [{ actorId: membership.userId }, { 'metadata.membershipId': membership._id.toString() }] }).sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, data: { items } });
  } catch (error) { next(error); }
});
export default router;
