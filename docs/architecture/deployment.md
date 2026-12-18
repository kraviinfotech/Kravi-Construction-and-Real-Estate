# Deployment Preparation

## Backend

Set every required value in the deployment platform's secret store:

- `NODE_ENV=production`
- `PORT`
- `MONGODB_URI`
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `ACCESS_TOKEN_TTL`
- `REFRESH_TOKEN_TTL_DAYS`
- `CORS_ORIGINS`
- `APP_URL`
- Azure Blob Storage credentials
- Super Admin bootstrap variables only during controlled provisioning

Use a MongoDB replica set or MongoDB Atlas in production. MongoDB transactions require replica-set compatibility.

## Frontend

Set `VITE_API_URL` to the public API origin and rebuild the frontend. The current API client should use this variable when deploying outside localhost.

## Health

- `/health` verifies process responsiveness.
- `/ready` returns HTTP 503 until MongoDB is connected.

## Backup

Create encrypted MongoDB backups on a separate schedule, test restore to a non-production cluster, and retain append-only audit history according to organizational policy.

## Azure Storage

Use a private Blob container. Account keys belong only in backend secrets. Generate short-lived SAS URLs for downloads. Application uploads fail explicitly if Azure configuration or confirmation is unavailable.
