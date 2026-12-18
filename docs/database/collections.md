# Database Collections

- companies
- users
- memberships
- roles
- invitations
- refreshtokensessions
- projects
- projectmemberships
- auditlogs
- notifications
- companysettings

Construction collections:
- sites
- dailysitereports
- tasks
- boqs
- materials
- warehouses
- stockbalances
- stocktransactions
- vendors
- purchaseorders
- contractors
- contractorbills
- labours
- attendances
- equipment
- qualityinspections
- safetyincidents

Real estate collections:
- leads
- channelpartners
- buildings
- wings
- floors
- units
- customers
- bookings
- agreements
- paymentschedules
- collections
- cancellations

Finance and document collections:
- accounts
- journalentries
- invoices
- vendorbills
- payments
- expenses
- projectbudgets
- approvals
- documents

Every company-owned document has `companyId`. Project-owned documents have `companyId` and `projectId` where applicable. Codes are unique within their tenant scope. Financial amounts use Decimal128.
