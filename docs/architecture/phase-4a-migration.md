# Phase 4A Migration Notes

No automatic destructive migration is required.

Before production use:

1. Back up MongoDB.
2. Create missing finance indexes using Mongoose `syncIndexes` only against a maintenance-approved database.
3. Populate account mappings for existing invoices and vendor bills:
   - `receivableAccountId`
   - `incomeAccountId`
   - `payableAccountId`
   - `purchaseAccountId`
4. Populate payment account mappings:
   - `paymentAccountId`
   - `receivableOrPayableAccountId`
5. Review existing `Payment.partyId` records. The field now represents a typed party record from Customer, Vendor or Contractor collections. It no longer implies a User reference.
6. Review posted and reversed journals. Reversal entries must have `status=Posted`, `isReversal=true`, and `reversalOfId` set.
7. Reconcile ProjectMembership records before enforcing project report access.
8. Review Document records and assign project/role/user permissions before enabling organization-wide document downloads.
