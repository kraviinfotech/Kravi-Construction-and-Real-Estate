export function validateUpload(file) {
  if (!file) throw new Error('No file provided');
  const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
  if (!allowed.includes(file.mimetype)) throw new Error('Unsupported file type');
  if (file.size > 10 * 1024 * 1024) throw new Error('File exceeds 10 MB');
}

export function getStorageStatus() {
  const configured = Boolean(process.env.AZURE_STORAGE_ACCOUNT_NAME && process.env.AZURE_STORAGE_ACCOUNT_KEY && process.env.AZURE_STORAGE_CONTAINER);
  return configured
    ? { configured: true, provider: 'Azure Blob Storage' }
    : { configured: false, provider: 'Azure Blob Storage', message: 'Azure Blob Storage credentials are not configured; uploads are unavailable.' };
}
