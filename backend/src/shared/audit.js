import AuditLog from '../modules/audit/audit.model.js';
export async function audit({ companyId, actorId, action, entityType, entityId, metadata = {}, ip, userAgent }) {
  await AuditLog.create({ companyId, actorId, action, entityType, entityId, metadata, ip, userAgent });
}
