import express from 'express';
import Membership from './membership.model.js';
import { authMiddleware } from '../../shared/auth.js';
import { tenantMiddleware, requirePermission } from '../../shared/tenant.js';

const router = express.Router();
router.use(authMiddleware, tenantMiddleware);
router.get('/', requirePermission('users.view'), async (req, res, next) => {
  try {
    const items = await Membership.find({ companyId: req.companyId }).populate('userId').populate('roleId');
    res.json({ success: true, data: { items } });
  } catch (error) { next(error); }
});
router.get('/me', async (req, res) => {
  res.json({ success: true, data: { membership: req.membership } });
});
export default router;
