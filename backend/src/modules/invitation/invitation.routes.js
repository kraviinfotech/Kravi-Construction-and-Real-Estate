import express from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import Invitation from './invitation.model.js';
import { authMiddleware } from '../../shared/auth.js';
import { tenantMiddleware, requirePermission } from '../../shared/tenant.js';
import { validate } from '../../shared/validate.js';
import { hashToken, randomToken } from '../../shared/auth.js';
import { AppError } from '../../shared/errors.js';
import { audit } from '../../shared/audit.js';

const router = express.Router();
router.use(authMiddleware, tenantMiddleware);
router.post('/', requirePermission('users.invite'), validate(z.object({ body: z.object({ email: z.email(), roleId: z.string().min(1) }) })), async (req, res, next) => {
  try {
    await Invitation.updateMany({ companyId: req.companyId, email: req.validated.body.email, status: 'Pending' }, { status: 'Revoked' });
    const token = randomToken();
    const invitation = await Invitation.create({
      companyId: req.companyId, email: req.validated.body.email, roleId: req.validated.body.roleId, invitedBy: req.user.id,
      tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'INVITATION_CREATED', entityType: 'Invitation', entityId: invitation._id });
    res.status(201).json({ success: true, data: { invitationId: invitation._id, expiresAt: invitation.expiresAt, acceptUrl: `${process.env.APP_URL || 'http://localhost:5173'}/accept-invitation/${token}` } });
  } catch (error) { next(error); }
});
router.get('/', requirePermission('users.view'), async (req, res, next) => {
  try { res.json({ success: true, data: { items: await Invitation.find({ companyId: req.companyId }).populate('roleId').sort({ createdAt: -1 }) } }); }
  catch (error) { next(error); }
});
router.post('/:invitationId/resend', requirePermission('users.invite'), async (req, res, next) => {
  try {
    const invitation = await Invitation.findOne({ _id: req.params.invitationId, companyId: req.companyId, status: 'Pending' }).select('+tokenHash');
    if (!invitation) throw new AppError(404, 'NOT_FOUND', 'Pending invitation not found');
    const token = randomToken();
    invitation.tokenHash = hashToken(token);
    invitation.expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await invitation.save();
    res.json({ success: true, data: { acceptUrl: `${process.env.APP_URL || 'http://localhost:5173'}/accept-invitation/${token}` } });
  } catch (error) { next(error); }
});
router.delete('/:invitationId', requirePermission('users.invite'), async (req, res, next) => {
  try {
    const invitation = await Invitation.findOneAndUpdate({ _id: req.params.invitationId, companyId: req.companyId, status: 'Pending' }, { status: 'Revoked' }, { new: true });
    if (!invitation) throw new AppError(404, 'NOT_FOUND', 'Pending invitation not found');
    res.json({ success: true, data: { invitation } });
  } catch (error) { next(error); }
});
export default router;
