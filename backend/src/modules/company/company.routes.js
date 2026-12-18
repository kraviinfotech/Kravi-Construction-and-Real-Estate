import express from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import Company from './company.model.js';
import CompanySettings from './company-settings.model.js';
import User from '../user/user.model.js';
import Membership from '../membership/membership.model.js';
import Role from '../role/role.model.js';
import { authMiddleware } from '../../shared/auth.js';
import { tenantMiddleware, requirePermission } from '../../shared/tenant.js';
import { validate } from '../../shared/validate.js';
import { AppError } from '../../shared/errors.js';
import { audit } from '../../shared/audit.js';

const router = express.Router();
const registerSchema = z.object({ body: z.object({
  companyName: z.string().min(2), companyCode: z.string().min(2).max(20),
  businessType: z.enum(['Construction', 'Builder', 'Real Estate', 'Contractor', 'Project Management', 'Property Developer']),
  email: z.email(), mobile: z.string().min(7), address: z.string().min(5), state: z.string().min(2),
  city: z.string().min(2), pincode: z.string().min(4), country: z.string().default('India'),
  gstin: z.string().optional(), pan: z.string().optional(),
  ownerName: z.string().min(2), ownerEmail: z.email(), ownerPassword: z.string().min(8).regex(/[A-Z]/).regex(/[0-9]/),
}) });

router.post('/register', validate(registerSchema), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    const b = req.validated.body;
    session.startTransaction();
    if (await Company.exists({ code: b.companyCode.toUpperCase() }).session(session)) throw new AppError(409, 'DUPLICATE_COMPANY_CODE', 'Company code already exists');
    if (await User.exists({ email: b.ownerEmail.toLowerCase() }).session(session)) throw new AppError(409, 'EMAIL_EXISTS', 'Email is already registered');
    const [company] = await Company.create([{
      name: b.companyName, code: b.companyCode, businessType: b.businessType, email: b.email, mobile: b.mobile,
      address: b.address, state: b.state, city: b.city, pincode: b.pincode, country: b.country, gstin: b.gstin, pan: b.pan,
    }], { session });
    const [owner] = await User.create([{ name: b.ownerName, email: b.ownerEmail, passwordHash: await bcrypt.hash(b.ownerPassword, 12), status: 'Active' }], { session });
    const ownerPermissions = [
      'projects.view','projects.create','projects.update','projects.delete','users.view','users.invite','users.manage',
      'company.settings','company.view','roles.manage','reports.view','approvals.manage',
      'sites.view','sites.create','sites.update','siteReports.submit','siteReports.approve','tasks.manage',
      'boq.view','boq.manage','boq.approve','inventory.view','inventory.manage','purchases.create','purchases.approve',
      'vendors.manage','contractors.manage','labour.manage','machinery.manage','quality.manage','safety.manage',
      'crm.view','crm.manage','leads.assign','properties.view','properties.manage','units.manage','bookings.create',
      'bookings.approve','bookings.cancel','customers.view','customers.manage','collections.view','collections.manage','agreements.manage',
      'finance.view','finance.manage','finance.approve','finance.post','expenses.manage','expenses.approve','budgets.view','budgets.manage','budgets.approve','approvals.view','approvals.manage','reports.view',
    ];
    const ownerRole = await Role.create([{ companyId: company._id, name: 'Company Owner', isSystem: true, permissions: ownerPermissions }], { session });
    const initialRoles = [
      ['Director', ownerPermissions],
      ['Project Manager', ['projects.view','projects.update','sites.view','sites.create','sites.update','siteReports.submit','tasks.manage','boq.view','inventory.view','inventory.manage','purchases.create','contractors.manage','labour.manage','machinery.manage','quality.manage','safety.manage']],
      ['Accountant', ['projects.view','boq.view','purchases.approve','contractors.manage','collections.view','collections.manage','reports.view']],
      ['Sales Executive', ['crm.view','crm.manage','leads.assign','properties.view','units.manage','bookings.create','customers.view','customers.manage','collections.view','agreements.manage']],
      ['Store Manager', ['projects.view','inventory.view','inventory.manage','purchases.create','vendors.manage']],
    ];
    await Role.insertMany(initialRoles.map(([name, permissions]) => ({ companyId: company._id, name, isSystem: true, permissions })), { session });
    await Membership.create([{ companyId: company._id, userId: owner._id, roleId: ownerRole[0]._id, status: 'Active' }], { session });
    await CompanySettings.create([{ companyId: company._id }], { session });
    await session.commitTransaction();
    await audit({ companyId: company._id, actorId: owner._id, action: 'COMPANY_REGISTERED', entityType: 'Company', entityId: company._id });
    res.status(201).json({ success: true, data: { company, owner: { id: owner._id, name: owner.name, email: owner.email } } });
  } catch (error) {
    await session.abortTransaction();
    next(error);
  } finally { await session.endSession(); }
});

router.use(authMiddleware);
router.get('/', tenantMiddleware, requirePermission('company.view'), async (req, res, next) => {
  try {
    const company = await Company.findById(req.companyId);
    if (!company) throw new AppError(404, 'NOT_FOUND', 'Company not found');
    res.json({ success: true, data: { company } });
  } catch (error) { next(error); }
});
router.get('/super-admin/list', async (req, res, next) => {
  if (req.user.platformRole !== 'Super Admin') return next(new AppError(403, 'FORBIDDEN', 'Forbidden'));
  try {
    const page = Number(req.query.page || 1), limit = Math.min(Number(req.query.limit || 20), 100);
    const filter = req.query.search ? { $text: { $search: req.query.search } } : {};
    const [items, total] = await Promise.all([Company.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), Company.countDocuments(filter)]);
    res.json({ success: true, data: { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
  } catch (error) { next(error); }
});
router.patch('/:companyId', tenantMiddleware, requirePermission('company.settings'), validate(z.object({ params: z.object({ companyId: z.string() }), body: z.object({ name: z.string().optional(), email: z.email().optional(), mobile: z.string().optional(), address: z.string().optional(), status: z.enum(['Active','Suspended','Inactive']).optional(), gstin: z.string().optional(), pan: z.string().optional() }) })), async (req, res, next) => {
  try {
    if (req.params.companyId !== req.companyId) throw new AppError(403, 'FORBIDDEN', 'Company mismatch');
    const company = await Company.findOneAndUpdate({ _id: req.companyId }, req.validated.body, { new: true, runValidators: true });
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'COMPANY_UPDATED', entityType: 'Company', entityId: company._id });
    res.json({ success: true, data: { company } });
  } catch (error) { next(error); }
});
export default router;
