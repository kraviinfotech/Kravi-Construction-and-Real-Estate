import express from 'express';
import Company from '../company/company.model.js';
import User from '../user/user.model.js';
import Project from '../project/project.model.js';
import Membership from '../membership/membership.model.js';
import AuditLog from '../audit/audit.model.js';
import { FinanceModels as FM } from '../finance/finance.models.js';
import { decimalValue } from '../../shared/money.js';
import { authMiddleware } from '../../shared/auth.js';
import { tenantMiddleware, authorizeProject, getAuthorizedProjectIds } from '../../shared/tenant.js';

const router = express.Router();
router.use(authMiddleware);
router.get('/platform', async (req, res, next) => {
  try {
    if (req.user.platformRole !== 'Super Admin') return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Forbidden' } });
    const [totalCompanies, activeCompanies, totalUsers, totalProjects, recentCompanies, activity] = await Promise.all([
      Company.countDocuments(), Company.countDocuments({ status: 'Active' }), User.countDocuments(), Project.countDocuments(),
      Company.find().sort({ createdAt: -1 }).limit(5),
      AuditLog.find().sort({ createdAt: -1 }).limit(10),
    ]);
    res.json({ success: true, data: { totalCompanies, activeCompanies, totalUsers, totalProjects, recentCompanies, activity } });
  } catch (error) { next(error); }
});
router.get('/company', tenantMiddleware, async (req, res, next) => {
  try {
    if (req.query.projectId) await authorizeProject(req, req.query.projectId);
    const projectFilter = req.query.projectId
      ? { _id: req.query.projectId }
      : req.user.platformRole !== 'Super Admin'
        ? { _id: { $in: await getAuthorizedProjectIds(req) } }
        : {};
    const projectStatusFilter = (status) => ({ companyId: req.companyId, ...projectFilter, ...(status && { status }) });
    const [totalProjects, activeProjects, completedProjects, onHoldProjects, teamMembers, recentActivities] = await Promise.all([
      Project.countDocuments(projectStatusFilter()),
      Project.countDocuments(projectStatusFilter('Active')),
      Project.countDocuments(projectStatusFilter('Completed')),
      Project.countDocuments(projectStatusFilter('On Hold')),
      Membership.countDocuments({ companyId: req.companyId, status: 'Active' }),
      AuditLog.find({ companyId: req.companyId, ...(req.query.projectId && { 'metadata.projectId': req.query.projectId }) }).sort({ createdAt: -1 }).limit(10),
    ]);
    res.json({ success: true, data: { totalProjects, activeProjects, completedProjects, onHoldProjects, teamMembers, pendingApprovals: 0, recentActivities, projectOverview: [] } });
  } catch (error) { next(error); }
});
router.get('/finance', tenantMiddleware, async (req, res, next) => {
  try {
    if (req.query.projectId) await authorizeProject(req, req.query.projectId);
    const projectFilter = req.query.projectId
      ? { projectId: req.query.projectId }
      : req.user.platformRole !== 'Super Admin'
        ? { projectId: { $in: await getAuthorizedProjectIds(req) } }
        : {};
    const [accounts, journals, invoices, bills, payments, expenses, approvals] = await Promise.all([
      FM.Account.countDocuments({ companyId: req.companyId, active: true }),
      FM.JournalEntry.find({ companyId: req.companyId, status: 'Posted', ...projectFilter }),
      FM.Invoice.find({ companyId: req.companyId, status: { $in: ['Issued','Partially Paid','Overdue'] }, ...projectFilter }),
      FM.VendorBill.find({ companyId: req.companyId, status: { $in: ['Approved','Partially Paid','Overdue'] }, ...projectFilter }),
      FM.Payment.find({ companyId: req.companyId, status: 'Confirmed', ...projectFilter }),
      FM.Expense.find({ companyId: req.companyId, status: 'Paid', ...projectFilter }),
      FM.Approval.countDocuments({ companyId: req.companyId, status: 'Pending' }),
    ]);
    const receivables = invoices.reduce((sum, item) => sum + decimalValue(item.outstandingAmount), 0);
    const payables = bills.reduce((sum, item) => sum + decimalValue(item.outstandingAmount), 0);
    const incoming = payments.filter((item) => item.direction === 'Incoming').reduce((sum, item) => sum + decimalValue(item.amount), 0);
    const outgoing = payments.filter((item) => item.direction === 'Outgoing').reduce((sum, item) => sum + decimalValue(item.amount), 0);
    const expensePaid = expenses.reduce((sum, item) => sum + decimalValue(item.amount), 0);
    res.json({ success: true, data: { activeAccounts: accounts, receivables, payables, cashAndBank: incoming - outgoing, netProfit: incoming - expensePaid - outgoing, pendingApprovals: approvals, recentTransactions: journals.slice(-10).reverse() } });
  } catch (error) { next(error); }
});
export default router;
