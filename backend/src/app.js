import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { randomUUID } from 'crypto';
import { env } from './config/env.js';
import { AppError } from './shared/errors.js';
import authRoutes from './modules/auth/auth.routes.js';
import companyRoutes from './modules/company/company.routes.js';
import projectRoutes from './modules/project/project.routes.js';
import userRoutes from './modules/user/user.routes.js';
import roleRoutes from './modules/role/role.routes.js';
import invitationRoutes from './modules/invitation/invitation.routes.js';
import notificationRoutes from './modules/notification/notification.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import projectMembershipRoutes from './modules/project/project.membership.routes.js';
import swaggerUi from 'swagger-ui-express';
import membershipRoutes from './modules/membership/membership.routes.js';
import constructionRoutes from './modules/construction/construction.routes.js';
import realEstateRoutes from './modules/real-estate/real-estate.routes.js';
import storageRoutes from './modules/storage/storage.routes.js';
import financeRoutes from './modules/finance/finance.routes.js';

export const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => { req.id = req.headers['x-request-id'] || randomUUID(); res.setHeader('x-request-id', req.id); next(); });
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    let isLocalDevelopmentOrigin = false;
    if (env.nodeEnv === 'development' && origin) {
      try {
        const parsedOrigin = new URL(origin);
        isLocalDevelopmentOrigin = ['http:', 'https:'].includes(parsedOrigin.protocol)
          && ['localhost', '127.0.0.1', '[::1]'].includes(parsedOrigin.hostname);
      } catch {
        isLocalDevelopmentOrigin = false;
      }
    }
    callback(null, !origin || env.corsOrigins.includes(origin) || isLocalDevelopmentOrigin);
  },
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use(morgan(':method :url :status :res[content-length] - :response-time ms'));
const openApi = {
  openapi: '3.0.3',
  info: { title: 'KRAVI BUILD API', version: '1.0.0' },
  servers: [{ url: '/api/v1' }],
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
  paths: {
    '/auth/login': { post: { summary: 'Authenticate a user', security: [] } },
    '/auth/refresh': { post: { summary: 'Rotate refresh token', security: [] } },
    '/companies/register': { post: { summary: 'Register a company and owner', security: [] } },
    '/projects': { get: { summary: 'List tenant projects' }, post: { summary: 'Create project' } },
    '/users': { get: { summary: 'List company users' } },
    '/invitations': { get: { summary: 'List invitations' }, post: { summary: 'Invite a user' } },
    '/construction/sites': { get: { summary: 'List sites' }, post: { summary: 'Create site' } },
    '/construction/dsr': { get: { summary: 'List daily site reports' }, post: { summary: 'Create DSR' } },
    '/construction/tasks': { get: { summary: 'List tasks' }, post: { summary: 'Create task' } },
    '/construction/boq': { get: { summary: 'List BOQ versions' }, post: { summary: 'Create BOQ' } },
    '/construction/stock/transactions': { post: { summary: 'Post stock transaction' } },
    '/construction/purchase-orders': { get: { summary: 'List purchase orders' }, post: { summary: 'Create purchase order' } },
    '/real-estate/leads': { get: { summary: 'List and search leads' }, post: { summary: 'Create lead' } },
    '/real-estate/units': { get: { summary: 'Search unit inventory' }, post: { summary: 'Create unit' } },
    '/real-estate/bookings': { get: { summary: 'List bookings' }, post: { summary: 'Create and reserve a unit booking' } },
    '/real-estate/collections': { get: { summary: 'List collections' }, post: { summary: 'Record pending collection' } },
    '/documents/status': { get: { summary: 'Check Azure Blob Storage configuration' } },
    '/documents/upload': { post: { summary: 'Upload a private document' } },
    '/finance/accounts': { get: { summary: 'List chart of accounts' }, post: { summary: 'Create account' } },
    '/finance/journals': { get: { summary: 'List journals' }, post: { summary: 'Create balanced journal' } },
    '/finance/invoices': { get: { summary: 'List customer invoices' }, post: { summary: 'Create GST invoice' } },
    '/finance/vendor-bills': { get: { summary: 'List vendor bills' }, post: { summary: 'Create vendor bill' } },
    '/finance/payments': { get: { summary: 'List payments' }, post: { summary: 'Create payment allocation' } },
    '/finance/expenses': { get: { summary: 'List expenses' }, post: { summary: 'Create expense' } },
    '/finance/approvals': { get: { summary: 'List approvals' }, post: { summary: 'Create approval workflow' } },
    '/finance/reports/trial-balance': { get: { summary: 'Trial balance report' } },
    '/finance/reports/profit-and-loss': { get: { summary: 'Profit and loss report' } },
    '/finance/reports/balance-sheet': { get: { summary: 'Balance sheet report' } },
    '/finance/reports/gst-summary': { get: { summary: 'GST input/output summary' } },
  },
};
app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(openApi));
app.get('/health', (req, res) => res.json({ success: true, data: { status: 'ok' }, requestId: req.id }));
app.get('/ready', (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ success: ready, data: { status: ready ? 'ready' : 'database unavailable' }, requestId: req.id });
});
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/companies', companyRoutes);
app.use('/api/v1/projects', projectRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/roles', roleRoutes);
app.use('/api/v1/invitations', invitationRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/dashboard', dashboardRoutes);
app.use('/api/v1/project-members', projectMembershipRoutes);
app.use('/api/v1/memberships', membershipRoutes);
app.use('/api/v1/construction', constructionRoutes);
app.use('/api/v1/real-estate', realEstateRoutes);
app.use('/api/v1/documents', storageRoutes);
app.use('/api/v1/finance', financeRoutes);
app.use((req, res) => res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Route not found' }, requestId: req.id }));
app.use((error, req, res, next) => {
  const statusCode = error instanceof AppError ? error.statusCode : 500;
  const code = error instanceof AppError ? error.code : 'INTERNAL_ERROR';
  const message = error instanceof AppError ? error.message : 'An unexpected error occurred';
  if (statusCode >= 500) console.error(error);
  res.status(statusCode).json({ success: false, error: { code, message, ...(error.details ? { details: error.details } : {}) }, requestId: req.id });
});
