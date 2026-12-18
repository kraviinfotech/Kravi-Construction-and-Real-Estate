# KRAVI BUILD

Production-oriented Construction & Real Estate Management ERP foundation.

## Structure

- `frontend/` - React, Vite, Tailwind CSS, React Router, TanStack Query and Zustand
- `backend/` - Express, Mongoose, JWT, Zod and Swagger documentation
- `docs/` - Architecture and database documentation

## Prerequisites

- Node.js 20+
- MongoDB 7+ (local, Docker or MongoDB Atlas)

## Setup

```powershell
npm install
Copy-Item backend/.env.example backend/.env
```

Set `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGINS` and optional Azure storage variables in `backend/.env`.

Run:

```powershell
npm run dev
```

Frontend: `http://localhost:5173`  
Backend: `http://localhost:4000`  
Swagger: `http://localhost:4000/api/v1/docs`

If the backend `PORT` differs from `4000`, set `VITE_API_URL` in
`frontend/.env.development.local` to `http://localhost:<PORT>/api/v1`.

## MongoDB

Use a dedicated database. For local MongoDB:

```powershell
New-Item -ItemType Directory -Force C:\data\kravi-build-mongodb
mongod --dbpath C:\data\kravi-build-mongodb --replSet rs0 --bind_ip 127.0.0.1 --port 27017
```

In another terminal, initialize the replica set once:

```powershell
mongosh "mongodb://127.0.0.1:27017/admin" --eval "rs.initiate()"
```

The replica set is required because company registration and financial workflows use MongoDB transactions. If MongoDB is already running as a Windows service, configure that service rather than starting a second `mongod` on the same port.

Set `MONGODB_URI=mongodb://127.0.0.1:27017/kravi_build`.
In development, the application uses the separate `construction` database by default;
set `MONGODB_DATABASE` to select another database name. This selects a logical
database on the same MongoDB server. MongoDB's physical data files remain in the
server's configured `dbPath`.

## Super Admin Bootstrap

Provision a Super Admin only from an operator shell:

```powershell
$env:BOOTSTRAP_SUPER_ADMIN_EMAIL="admin@example.com"
$env:BOOTSTRAP_SUPER_ADMIN_PASSWORD="A-Strong-Password-123"
$env:MONGODB_URI="mongodb://127.0.0.1:27017/kravi_build"
npm run bootstrap:super-admin
```

Do not expose bootstrap credentials through a public route.

## Azure Blob Storage

Set `AZURE_STORAGE_ACCOUNT_NAME`, `AZURE_STORAGE_ACCOUNT_KEY` and `AZURE_STORAGE_CONTAINER`. If absent, the storage status reports that uploads are unavailable rather than pretending a file was stored.

## Test

```powershell
npm test
npm run build
```

Set `MONGODB_TEST_URI` to run integration tests against a dedicated test database. If unset, the test suite uses MongoDB Memory Server.

## Finance

Finance endpoints are available under `/api/v1/finance`. They include chart of accounts, balanced journals, customer invoices, vendor bills, atomic payment allocations, expenses, project budgets, approvals and posted-ledger reports.
