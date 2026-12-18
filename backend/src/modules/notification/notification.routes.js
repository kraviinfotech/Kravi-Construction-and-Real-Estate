import express from 'express';
import Notification from './notification.model.js';
import { authMiddleware } from '../../shared/auth.js';
import { tenantMiddleware } from '../../shared/tenant.js';
import { AppError } from '../../shared/errors.js';

const router = express.Router();
router.use(authMiddleware, tenantMiddleware);
router.get('/', async (req, res, next) => {
  try {
    const items = await Notification.find({ companyId: req.companyId, userId: req.user.id }).sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, data: { items } });
  } catch (error) { next(error); }
});
router.patch('/:notificationId/read', async (req, res, next) => {
  try {
    const item = await Notification.findOneAndUpdate({ _id: req.params.notificationId, companyId: req.companyId, userId: req.user.id }, { readAt: new Date() }, { new: true });
    if (!item) throw new AppError(404, 'NOT_FOUND', 'Notification not found');
    res.json({ success: true, data: { notification: item } });
  } catch (error) { next(error); }
});
export default router;
