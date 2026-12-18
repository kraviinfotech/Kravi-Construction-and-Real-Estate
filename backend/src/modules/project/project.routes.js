import express from 'express';
import { z } from 'zod';
import Project from './project.model.js';
import ProjectMembership from './project-membership.model.js';
import { authMiddleware } from '../../shared/auth.js';
import { tenantMiddleware, requirePermission, requireProject } from '../../shared/tenant.js';
import { validate } from '../../shared/validate.js';
import { AppError } from '../../shared/errors.js';
import { audit } from '../../shared/audit.js';

const router = express.Router();
router.use(authMiddleware, tenantMiddleware);
const projectBody = z.object({
  name: z.string().min(2), code: z.string().min(2).max(30), projectType: z.enum(['Residential','Commercial','Industrial','Infrastructure','Mixed Use','Other']),
  description: z.string().optional(), location: z.string().optional(), address: z.string().optional(), city: z.string().optional(), state: z.string().optional(),
  country: z.string().optional(), pincode: z.string().optional(), startDate: z.coerce.date().optional(), expectedCompletionDate: z.coerce.date().optional(),
  estimatedBudget: z.union([z.string(), z.number()]).optional(), projectManagerId: z.string().optional(), status: z.enum(['Planning','Active','On Hold','Completed','Cancelled']).optional(),
});
router.get('/', async (req, res, next) => {
  try {
    const page = Number(req.query.page || 1), limit = Math.min(Number(req.query.limit || 20), 100);
    const filter = { companyId: req.companyId };
    if (req.query.search) filter.$text = { $search: req.query.search };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.projectType) filter.projectType = req.query.projectType;
    if (req.user.platformRole !== 'Super Admin') {
      const memberships = await ProjectMembership.find({ companyId: req.companyId, userId: req.user.id, status: 'Active' }).select('projectId');
      filter._id = { $in: memberships.map((m) => m.projectId) };
    }
    const [items, total] = await Promise.all([Project.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), Project.countDocuments(filter)]);
    res.json({ success: true, data: { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
  } catch (error) { next(error); }
});
router.post('/', requirePermission('projects.create'), validate(z.object({ body: projectBody })), async (req, res, next) => {
  try {
    if (await Project.exists({ companyId: req.companyId, code: req.validated.body.code.toUpperCase() })) throw new AppError(409, 'DUPLICATE_PROJECT_CODE', 'Project code already exists in this company');
    const project = await Project.create({ ...req.validated.body, companyId: req.companyId });
    await ProjectMembership.create({ companyId: req.companyId, projectId: project._id, userId: req.user.id, status: 'Active', permissions: ['project.view','project.update','project.manage-team'] });
    if (req.validated.body.projectManagerId) await ProjectMembership.findOneAndUpdate(
      { companyId: req.companyId, projectId: project._id, userId: req.validated.body.projectManagerId },
      { companyId: req.companyId, projectId: project._id, userId: req.validated.body.projectManagerId, status: 'Active', permissions: ['project.view','project.update','project.manage-team'] },
      { upsert: true });
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'PROJECT_CREATED', entityType: 'Project', entityId: project._id });
    res.status(201).json({ success: true, data: { project } });
  } catch (error) { next(error); }
});
router.get('/:projectId', requireProject, async (req, res, next) => {
  try {
    const project = await Project.findOne({ _id: req.params.projectId, companyId: req.companyId });
    if (!project) throw new AppError(404, 'NOT_FOUND', 'Project not found');
    res.json({ success: true, data: { project } });
  } catch (error) { next(error); }
});
router.patch('/:projectId', requireProject, requirePermission('projects.update'), validate(z.object({ params: z.object({ projectId: z.string() }), body: projectBody.partial() })), async (req, res, next) => {
  try {
    const project = await Project.findOneAndUpdate({ _id: req.params.projectId, companyId: req.companyId }, req.validated.body, { new: true, runValidators: true });
    if (!project) throw new AppError(404, 'NOT_FOUND', 'Project not found');
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'PROJECT_UPDATED', entityType: 'Project', entityId: project._id });
    res.json({ success: true, data: { project } });
  } catch (error) { next(error); }
});
router.delete('/:projectId', requireProject, requirePermission('projects.delete'), async (req, res, next) => {
  try {
    const project = await Project.findOneAndUpdate({ _id: req.params.projectId, companyId: req.companyId }, { status: 'Archived' }, { new: true });
    if (!project) throw new AppError(404, 'NOT_FOUND', 'Project not found');
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'PROJECT_ARCHIVED', entityType: 'Project', entityId: project._id });
    res.json({ success: true, data: { project } });
  } catch (error) { next(error); }
});
export default router;
