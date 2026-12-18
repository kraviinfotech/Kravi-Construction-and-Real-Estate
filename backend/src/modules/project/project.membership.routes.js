import express from 'express';
import { z } from 'zod';
import ProjectMembership from './project-membership.model.js';
import { authMiddleware } from '../../shared/auth.js';
import { tenantMiddleware, requirePermission } from '../../shared/tenant.js';
import { validate } from '../../shared/validate.js';
import { AppError } from '../../shared/errors.js';

const router = express.Router();
router.use(authMiddleware, tenantMiddleware);
router.get('/:projectId', async (req, res, next) => {
  try {
    const membership = await ProjectMembership.find({ companyId: req.companyId, projectId: req.params.projectId }).populate('userId');
    res.json({ success: true, data: { items: membership } });
  } catch (error) { next(error); }
});
router.post('/:projectId', requirePermission('projects.update'), validate(z.object({ params: z.object({ projectId: z.string() }), body: z.object({ userId: z.string(), permissions: z.array(z.string()).default(['project.view']) }) })), async (req, res, next) => {
  try {
    const item = await ProjectMembership.findOneAndUpdate(
      { companyId: req.companyId, projectId: req.params.projectId, userId: req.validated.body.userId },
      { companyId: req.companyId, projectId: req.params.projectId, userId: req.validated.body.userId, permissions: req.validated.body.permissions, status: 'Active' },
      { upsert: true, new: true });
    res.status(201).json({ success: true, data: { membership: item } });
  } catch (error) { next(error); }
});
router.delete('/:projectId/:userId', requirePermission('projects.update'), async (req, res, next) => {
  try {
    const item = await ProjectMembership.findOneAndUpdate({ companyId: req.companyId, projectId: req.params.projectId, userId: req.params.userId }, { status: 'Inactive' }, { new: true });
    if (!item) throw new AppError(404, 'NOT_FOUND', 'Project membership not found');
    res.json({ success: true, data: { membership: item } });
  } catch (error) { next(error); }
});
export default router;
