# KRAVI BUILD Architecture

The backend is an Express modular monolith. Modules separate Mongoose models, routes, validation, services and authorization. MongoDB is the system of record.

Tenant identity comes from the authenticated user and the `x-company-id` header. The tenant middleware loads an active Membership and Role for that company. API queries add `companyId` to every company-owned read or mutation. Project routes additionally require a ProjectMembership.

The frontend uses Vite, React, Tailwind CSS, React Router, TanStack Query and Zustand. It stores the access token and active company only in browser application state; refresh tokens are HTTP-only cookies.
