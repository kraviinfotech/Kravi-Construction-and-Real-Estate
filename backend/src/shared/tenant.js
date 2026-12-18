import Membership from '../modules/membership/membership.model.js';
import { forbidden } from './errors.js';
import Project from '../modules/project/project.model.js';
import ProjectMembership from '../modules/project/project-membership.model.js';
import mongoose from 'mongoose';
import Company from '../modules/company/company.model.js';

export async function tenantMiddleware(req, res, next) {
  try {
    const companyId = req.headers['x-company-id'];
    if (!companyId) throw forbidden('Active company is required');
    if (!mongoose.isValidObjectId(companyId)) throw forbidden('Invalid active company');
    const company = await Company.findById(companyId).select('_id status');
    if (!company) throw forbidden('Active company not found');
    if (company.status !== 'Active' && req.user.platformRole !== 'Super Admin') throw forbidden('Active company is not available');
    if (req.user.platformRole === 'Super Admin') {
      req.companyId = companyId;
      req.membership = null;
      req.permissions = [];
      return next();
    }
    const membership = await Membership.findOne({ companyId, userId: req.user.id, status: 'Active' }).populate('roleId');
    if (!membership) throw forbidden('No active membership for this company');
    req.companyId = companyId;
    req.membership = membership;
    req.permissions = membership.roleId?.permissions || [];
    next();
  } catch (error) { next(error); }
}

export function requirePermission(...permissions) {
  return (req, res, next) => {
    if (req.user.platformRole === 'Super Admin') return next();
    if (permissions.every((permission) => req.permissions.includes(permission))) return next();
    next(forbidden('You do not have permission'));
  };
}

export async function requireProject(req, res, next) {
  try {
    const projectId = req.params.projectId || req.body?.projectId || req.query?.projectId;
    if (!projectId) throw forbidden('Project is required');
    await authorizeProject(req, projectId);
    next();
  } catch (error) { next(error); }
}

export async function authorizeProject(req, projectId) {
  if (!projectId) throw forbidden('Project is required');
  if (!mongoose.isValidObjectId(projectId)) throw forbidden('Invalid project');
  const project = await Project.findOne({ _id: projectId, companyId: req.companyId });
  if (!project) throw forbidden('Project does not belong to the active company');
  if (req.user.platformRole !== 'Super Admin') {
    const membership = await ProjectMembership.findOne({
      companyId: req.companyId,
      projectId: project._id,
      userId: req.user.id,
      status: 'Active',
    });
    if (!membership) throw forbidden('No active project membership');
    req.projectMembership = membership;
  }
  req.projectId = project._id.toString();
  return project;
}

export function requireProjectAccess({ required = true } = {}) {
  return async (req, res, next) => {
    try {
      const projectId = req.params.projectId || req.body?.projectId || req.query?.projectId;
      if (!projectId) {
        if (required) throw forbidden('Project is required');
        return next();
      }
      await authorizeProject(req, projectId);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export async function getAuthorizedProjectIds(req) {
  if (req.user.platformRole === 'Super Admin') {
    const projects = await Project.find({ companyId: req.companyId }).select('_id');
    return projects.map((project) => project._id);
  }
  const memberships = await ProjectMembership.find({
    companyId: req.companyId,
    userId: req.user.id,
    status: 'Active',
  }).select('projectId');
  return memberships.map((membership) => membership.projectId);
}

export async function authorizeExistingProjectRecord(req, Model, id) {
  if (!mongoose.isValidObjectId(id)) throw forbidden('Invalid record');
  const record = await Model.findOne({ _id: id, companyId: req.companyId });
  if (!record) throw forbidden('Record not found');
  if (record.projectId) await authorizeProject(req, record.projectId);
  return record;
}
