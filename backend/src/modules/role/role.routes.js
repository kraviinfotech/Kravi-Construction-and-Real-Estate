import express from 'express';
import { z } from 'zod';
import Role from './role.model.js';
import { authMiddleware } from '../../shared/auth.js';
import { tenantMiddleware, requirePermission } from '../../shared/tenant.js';
import { validate } from '../../shared/validate.js';
import { AppError } from '../../shared/errors.js';

const router = express.Router();
router.use(authMiddleware, tenantMiddleware);
router.get('/', requirePermission('users.view'), async (req, res, next) => {
  try { res.json({ success: true, data: { items: await Role.find({ companyId: req.companyId }).sort({ name: 1 }) } }); }
  catch (error) { next(error); }
});
router.post('/', requirePermission('roles.manage'), validate(z.object({ body: z.object({ name: z.string().min(2), permissions: z.array(z.string()).min(1) }) })), async (req, res, next) => {
  try {
    if (await Role.exists({ companyId: req.companyId, name: req.validated.body.name })) throw new AppError(409, 'DUPLICATE_ROLE', 'Role already exists');
    const role = await Role.create({ companyId: req.companyId, ...req.validated.body });
    res.status(201).json({ success: true, data: { role } });
  } catch (error) { next(error); }
});
router.patch('/:roleId', requirePermission('roles.manage'), validate(z.object({ params: z.object({ roleId: z.string() }), body: z.object({ name: z.string().optional(), permissions: z.array(z.string()).optional() }) })), async (req, res, next) => {
  try {
    const role = await Role.findOneAndUpdate({ _id: req.params.roleId, companyId: req.companyId }, req.validated.body, { new: true, runValidators: true });
    if (!role) throw new AppError(404, 'NOT_FOUND', 'Role not found');
    res.json({ success: true, data: { role } });
  } catch (error) { next(error); }
});
export default router;
