# Documents and approvals

Project documents use shared project facts, type-specific forms or uploads, and common document list actions. A user picks a project and opens or creates a document. Saved versions let the team revisit the content that was reviewed. The [documents module](../../backend/src/modules/documents), [document workflow module](../../backend/src/modules/doc-flow) and [document list pages](../../rippotai-erp-frontend/src/pages/doc-lists) show the backend and frontend boundaries.

The review workflow supports approval, revision, rejection and archival. Review state, approval queue entries, document comments and client shares have separate responsibilities. For a change to an approval rule, verify it on both the document list and approval queue and check the state of the reviewed version after a later edit.

## From a saved record to approved evidence

A document can originate in an ERP form or arrive as an uploaded file. Native records keep their source module’s review actions. When staff upload from a Command Center checklist, the selected project and requirement are carried into the shared upload form. The resulting record appears in the register and can satisfy the requirement once it has passed review. Replacing an approved upload sends it through review again when its type requires approval.

The approval queue helps reviewers find work awaiting a decision. Comments carry the discussion on the document, while client sharing is a publication step that governs which approved material can be delivered externally. Keeping these steps distinct lets staff discuss and revise a record before it is shared.

| Area | Where the work landed |
| --- | --- |
| Project facts and autofill | [Shared document data](shared-document-data.md) and [autofill migration](../../backend/migrations/20261030_autofill_project_facts.sql) |
| Common review state and approval queue | [Review migration](../../backend/migrations/20261114_doclist_reviews.sql), [review state code](../../backend/src/modules/doc-flow/document-review-state.ts), [approval queue migration](../../backend/migrations/20261130_approval_queue.sql) |
| Comments and client publication | [Comments migration](../../backend/migrations/20261209_document_comments.sql), [client shares migration](../../backend/migrations/20261130_client_document_shares.sql) |
| Templates and output | [Templates app](templates-app.md), [contract template migration](../../backend/migrations/20261130_contract_templates.sql), [brand rules](BRAND-DOCUMENTS.md), [reference templates](../templates) |

## Generating and delivering exports

Export implementations include browser-generated files and queued server-generated jobs. The [exports module](../../backend/src/modules/exports) and [worker runbook](export-workers.md) describe the queued path. Follow the job from submission to completed download, including authorization and failure handling. For a template adjustment, compare exported rows or pages against the saved source record and check the generated filename.
