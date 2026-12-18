# Finance, Workflow and Production Layer

Prompt 3 adds company-scoped finance and approval infrastructure.

Financial records use Decimal128 amounts and MongoDB transactions for journal, payment and reversal workflows. Posted journal entries are immutable through application routes and require reversal entries for correction.

The approval engine stores sequential role or user approval steps and prevents requester approval, duplicate terminal approval and concurrent state changes.

The document library extends Azure Blob Storage with company/project metadata, expiry and version history. Blob keys remain scoped to the company identifier and short-lived SAS URLs are used for downloads.

Financial reports derive only from posted journal entries or the corresponding issued financial documents, with GST output/input summaries separated.
