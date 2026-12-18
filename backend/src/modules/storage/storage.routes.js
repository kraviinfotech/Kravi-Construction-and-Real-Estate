import express from 'express';
import multer from 'multer';
import { BlobServiceClient, StorageSharedKeyCredential, generateBlobSASQueryParameters, BlobSASPermissions } from '@azure/storage-blob';
import { authMiddleware } from '../../shared/auth.js';
import { tenantMiddleware, requirePermission } from '../../shared/tenant.js';
import { AppError } from '../../shared/errors.js';
import { getStorageStatus, validateUpload } from './storage.service.js';
import { FinanceModels } from '../finance/finance.models.js';
import { audit } from '../../shared/audit.js';
import { authorizeProject } from '../../shared/tenant.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
router.use(authMiddleware);
router.get('/status', tenantMiddleware, (req, res) => res.json({ success: true, data: getStorageStatus() }));
router.post('/upload', tenantMiddleware, requirePermission('company.settings'), upload.single('file'), async (req, res, next) => {
  try {
    if (req.body.projectId) await authorizeProject(req, req.body.projectId);
    validateUpload(req.file);
    const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
    const accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;
    const containerName = process.env.AZURE_STORAGE_CONTAINER;
    if (!accountName || !accountKey || !containerName) throw new AppError(503, 'STORAGE_NOT_CONFIGURED', 'Azure Blob Storage credentials are not configured');
    const credential = new StorageSharedKeyCredential(accountName, accountKey);
    const client = new BlobServiceClient(`https://${accountName}.blob.core.windows.net`, credential);
    const container = client.getContainerClient(containerName);
    await container.createIfNotExists();
    const safeName = req.file.originalname.replace(/[^a-zA-Z0-9.-]/g, '-');
    const blobName = `${req.companyId}/${Date.now()}-${safeName}`;
    const block = container.getBlockBlobClient(blobName);
    await block.uploadData(req.file.buffer, { blobHTTPHeaders: { blobContentType: req.file.mimetype } });
    res.status(201).json({ success: true, data: { blobName, fileName: req.file.originalname, mimeType: req.file.mimetype } });
  } catch (error) { next(error); }
});
router.get('/library', tenantMiddleware, requirePermission('company.settings'), async (req, res, next) => {
  try {
    if (req.query.projectId) await authorizeProject(req, req.query.projectId);
    const filter = { companyId: req.companyId };
    if (req.query.projectId) filter.projectId = req.query.projectId;
    if (req.query.category) filter.category = req.query.category;
    if (req.query.search) filter.$text = { $search: req.query.search };
    const items = await FinanceModels.Document.find(filter).sort({ createdAt: -1 }).limit(100);
    res.json({ success: true, data: { items } });
  } catch (error) { next(error); }
});
router.post('/library', tenantMiddleware, requirePermission('company.settings'), upload.single('file'), async (req, res, next) => {
  try {
    if (req.body.projectId) await authorizeProject(req, req.body.projectId);
    validateUpload(req.file);
    const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
    const accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;
    const containerName = process.env.AZURE_STORAGE_CONTAINER;
    if (!accountName || !accountKey || !containerName) throw new AppError(503, 'STORAGE_NOT_CONFIGURED', 'Azure Blob Storage credentials are not configured');
    const credential = new StorageSharedKeyCredential(accountName, accountKey);
    const client = new BlobServiceClient(`https://${accountName}.blob.core.windows.net`, credential);
    const container = client.getContainerClient(containerName);
    await container.createIfNotExists();
    const safeName = req.file.originalname.replace(/[^a-zA-Z0-9.-]/g, '-');
    const blobName = `${req.companyId}/${Date.now()}-${safeName}`;
    await container.getBlockBlobClient(blobName).uploadData(req.file.buffer, { blobHTTPHeaders: { blobContentType: req.file.mimetype } });
    const document = await FinanceModels.Document.create({
      companyId: req.companyId, projectId: req.body.projectId || undefined, name: req.body.name || req.file.originalname,
      category: req.body.category || 'General', description: req.body.description,
      blobName, mimeType: req.file.mimetype, size: req.file.size,
      expiryDate: req.body.expiryDate || undefined,
      versions: [{ blobName, uploadedBy: req.user.id, mimeType: req.file.mimetype, size: req.file.size }],
    });
    res.status(201).json({ success: true, data: { document } });
  } catch (error) { next(error); }
});
router.post('/library/:id/version', tenantMiddleware, requirePermission('company.settings'), upload.single('file'), async (req, res, next) => {
  try {
    validateUpload(req.file);
    const document = await FinanceModels.Document.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!document) throw new AppError(404, 'NOT_FOUND', 'Document not found');
    if (document.projectId) await authorizeProject(req, document.projectId);
    const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
    const accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;
    const containerName = process.env.AZURE_STORAGE_CONTAINER;
    if (!accountName || !accountKey || !containerName) throw new AppError(503, 'STORAGE_NOT_CONFIGURED', 'Azure Blob Storage credentials are not configured');
    const credential = new StorageSharedKeyCredential(accountName, accountKey);
    const client = new BlobServiceClient(`https://${accountName}.blob.core.windows.net`, credential);
    const container = client.getContainerClient(containerName);
    const safeName = req.file.originalname.replace(/[^a-zA-Z0-9.-]/g, '-');
    const blobName = `${req.companyId}/${Date.now()}-v-${safeName}`;
    await container.getBlockBlobClient(blobName).uploadData(req.file.buffer, { blobHTTPHeaders: { blobContentType: req.file.mimetype } });
    document.versions.push({ blobName, uploadedBy: req.user.id, mimeType: req.file.mimetype, size: req.file.size });
    document.blobName = blobName;
    document.mimeType = req.file.mimetype;
    document.size = req.file.size;
    await document.save();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'DOCUMENT_VERSION_UPLOADED', entityType: 'Document', entityId: document._id });
    res.status(201).json({ success: true, data: { document } });
  } catch (error) { next(error); }
});
router.patch('/library/:id/archive', tenantMiddleware, requirePermission('company.settings'), async (req, res, next) => {
  try {
    const document = await FinanceModels.Document.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!document) throw new AppError(404, 'NOT_FOUND', 'Document not found');
    if (document.projectId) await authorizeProject(req, document.projectId);
    document.status = 'Archived';
    await document.save();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'DOCUMENT_ARCHIVED', entityType: 'Document', entityId: document._id });
    res.json({ success: true, data: { document } });
  } catch (error) { next(error); }
});
router.delete('/library/:id', tenantMiddleware, requirePermission('company.settings'), async (req, res, next) => {
  try {
    const document = await FinanceModels.Document.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!document) throw new AppError(404, 'NOT_FOUND', 'Document not found');
    if (document.projectId) await authorizeProject(req, document.projectId);
    document.status = 'Archived';
    await document.save();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'DOCUMENT_DELETE_REQUESTED', entityType: 'Document', entityId: document._id });
    res.json({ success: true, data: { document } });
  } catch (error) { next(error); }
});
router.get('/library/:id/download', tenantMiddleware, async (req, res, next) => {
  try {
    const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
    const accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;
    const containerName = process.env.AZURE_STORAGE_CONTAINER;
    if (!accountName || !accountKey || !containerName) throw new AppError(503, 'STORAGE_NOT_CONFIGURED', 'Azure Blob Storage credentials are not configured');
    const document = await FinanceModels.Document.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!document) throw new AppError(404, 'NOT_FOUND', 'Document not found');
    if (document.status !== 'Active') throw new AppError(403, 'FORBIDDEN', 'Document is not active');
    if (document.projectId) await authorizeProject(req, document.projectId);
    if (document.permissions?.length) {
      const roleId = req.membership.roleId?._id?.toString() || req.membership.roleId?.toString();
      const permitted = document.permissions.some((permission) =>
        permission.userId?.toString() === req.user.id ||
        (roleId && permission.roleId?.toString() === roleId));
      if (!permitted && req.user.platformRole !== 'Super Admin') throw new AppError(403, 'FORBIDDEN', 'Document permission denied');
    }
    const credential = new StorageSharedKeyCredential(accountName, accountKey);
    const sas = generateBlobSASQueryParameters({
      containerName, blobName: document.blobName, permissions: BlobSASPermissions.parse('r'), startsOn: new Date(Date.now() - 60 * 1000), expiresOn: new Date(Date.now() + 10 * 60 * 1000),
    }, credential).toString();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'DOCUMENT_DOWNLOAD_AUTHORIZED', entityType: 'Document', entityId: document._id });
    res.json({ success: true, data: { downloadUrl: `https://${accountName}.blob.core.windows.net/${containerName}/${encodeURIComponent(document.blobName)}?${sas}` } });
  } catch (error) { next(error); }
});
router.get('/:blobName/download', tenantMiddleware, async (req, res, next) => {
  try {
    const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
    const accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;
    const containerName = process.env.AZURE_STORAGE_CONTAINER;
    if (!accountName || !accountKey || !containerName) throw new AppError(503, 'STORAGE_NOT_CONFIGURED', 'Azure Blob Storage credentials are not configured');
    const blobName = req.params.blobName;
    if (!blobName.startsWith(`${req.companyId}/`)) throw new AppError(403, 'FORBIDDEN', 'Document does not belong to the active company');
    const document = await FinanceModels.Document.findOne({ companyId: req.companyId, blobName });
    if (!document) throw new AppError(404, 'NOT_FOUND', 'Document not found');
    if (document.status !== 'Active') throw new AppError(403, 'FORBIDDEN', 'Document is not active');
    if (document.projectId) await authorizeProject(req, document.projectId);
    if (document.permissions?.length) {
      const roleId = req.membership.roleId?._id?.toString() || req.membership.roleId?.toString();
      const permitted = document.permissions.some((permission) =>
        permission.userId?.toString() === req.user.id ||
        (roleId && permission.roleId?.toString() === roleId));
      if (!permitted && req.user.platformRole !== 'Super Admin') throw new AppError(403, 'FORBIDDEN', 'Document permission denied');
    }
    const credential = new StorageSharedKeyCredential(accountName, accountKey);
    const sas = generateBlobSASQueryParameters({
      containerName, blobName, permissions: BlobSASPermissions.parse('r'), startsOn: new Date(Date.now() - 60 * 1000), expiresOn: new Date(Date.now() + 10 * 60 * 1000),
    }, credential).toString();
    await audit({ companyId: req.companyId, actorId: req.user.id, action: 'DOCUMENT_DOWNLOAD_AUTHORIZED', entityType: 'Document', entityId: document._id });
    res.json({ success: true, data: { downloadUrl: `https://${accountName}.blob.core.windows.net/${containerName}/${encodeURIComponent(blobName)}?${sas}` } });
  } catch (error) { next(error); }
});
export default router;
